import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { DataImportEntityType, Prisma } from '@prisma/client';
import type {
  FieldMappingDict,
  ImportPreviewResult,
  ImportRowError,
} from '@agentcrm/types';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';
import { ContactsService } from '../contacts/contacts.service';
import { CompaniesService } from '../companies/companies.service';
import { DealsService } from '../deals/deals.service';
import { CreateContactDto } from '../contacts/dto/create-contact.dto';
import { CreateCompanyDto } from '../companies/dto/create-company.dto';
import { CreateDealDto } from '../deals/dto/create-deal.dto';
import { ContactImportValidator } from './validators/contact-import.validator';
import { CompanyImportValidator } from './validators/company-import.validator';
import { DealImportValidator } from './validators/deal-import.validator';
import { CustomFieldValidator } from '../custom-fields/validators/custom-field.validator';
import { DataImportRepository } from './repositories/data-import.repository';
import { parseCsv } from './utils/csv-parser.util';
import { parseJson } from './utils/json-parser.util';
import { mapFields, normalizeRow } from './utils/import-executor.util';
import type { DealImportDefaults } from './interfaces/import-result.interface';
import { ImportExecuteResponseDto } from './dto/import-response.dto';
import { DataImportResponseDto } from './dto/data-import-response.dto';
import { PaginatedDataImportsResponseDto } from './dto/paginated-data-imports-response.dto';
import type { QueryImportHistoryDto } from './dto/query-import-history.dto';

// Prisma's default interactive-transaction timeout (5s) is comfortable
// for a handful of rows but not for the brief's "1000 records, no
// timeout" checklist item — every `create()` call inside the loop does
// real work (dedup reads, tag get-or-create, the insert itself), so a
// large import genuinely needs more wall-clock time than the default
// allows. 60s is generous without being unbounded — see README.md
// "Import / Export §Performance considerations".
const IMPORT_TRANSACTION_TIMEOUT_MS = 60_000;

interface ValidatedRow {
  rowNumber: number;
  instance: CreateContactDto | CreateCompanyDto | CreateDealDto;
}

/**
 * Owns the whole import pipeline: parse → map → normalize → validate →
 * (dry-run stops here) → execute. Every validation step reuses the
 * exact same `CreateContactDto`/`CreateCompanyDto`/`CreateDealDto`
 * classes `POST /contacts`/`/companies`/`/deals` validate against (via
 * the `*ImportValidator`s — see their doc comments), and every write
 * reuses the exact same `ContactsService`/`CompaniesService`/
 * `DealsService.create()` methods those REST endpoints call — nothing
 * about Contact/Company/Deal business rules is reimplemented here.
 *
 * Transactional: `executeImport` never creates a single record unless
 * EVERY row in the file validated successfully, and the actual writes
 * all happen inside one `prisma.$transaction()` — a failure on row 500
 * of 1000 rolls back rows 1-499 too. See README.md "Import / Export
 * §Architectural decisions" for why validation happens up front rather
 * than "insert until something breaks."
 */
@Injectable()
export class ImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contactsService: ContactsService,
    private readonly companiesService: CompaniesService,
    private readonly dealsService: DealsService,
    private readonly contactValidator: ContactImportValidator,
    private readonly companyValidator: CompanyImportValidator,
    private readonly dealValidator: DealImportValidator,
    private readonly customFieldValidator: CustomFieldValidator,
    private readonly dataImportRepository: DataImportRepository,
  ) {}

  parseFile(
    file: Express.Multer.File,
    fileFormat: 'csv' | 'json',
  ): Record<string, unknown>[] {
    return fileFormat === 'csv'
      ? parseCsv(file.buffer)
      : parseJson(file.buffer);
  }

  /**
   * The shared core of both preview and execute — maps, normalizes, and
   * validates every row, never writing anything. `dealDefaults` is
   * required (and only meaningful) for `entityType: 'DEAL'` — see
   * `DealImportValidator`'s doc comment.
   */
  async validateRows(
    rows: Record<string, unknown>[],
    entityType: DataImportEntityType,
    fieldMapping: FieldMappingDict,
    organizationId: string,
    dealDefaults?: DealImportDefaults,
  ): Promise<{ validRows: ValidatedRow[]; errors: ImportRowError[] }> {
    const validRows: ValidatedRow[] = [];
    const errors: ImportRowError[] = [];

    for (const [index, row] of rows.entries()) {
      // +2, not +1: row 0 of the parsed array is the CSV's second file
      // line (line 1 is the header) — matching what a human looking at
      // the file in a spreadsheet would call "row 3" for a bad third
      // data row. Applied uniformly to JSON imports too for one
      // consistent convention, even though JSON has no header line.
      const rowNumber = index + 2;
      const mapped = mapFields(row, fieldMapping);
      const normalized = normalizeRow(mapped, entityType);

      const result = await this.validateOne(
        entityType,
        normalized,
        organizationId,
        dealDefaults,
      );

      if (result.isValid) {
        validRows.push({ rowNumber, instance: result.instance });
      } else {
        for (const error of result.errors) {
          errors.push({ rowNumber, field: error.field, reason: error.reason });
        }
      }
    }

    return { validRows, errors };
  }

  async previewImport(
    rows: Record<string, unknown>[],
    entityType: DataImportEntityType,
    fieldMapping: FieldMappingDict,
    organizationId: string,
    dealDefaults?: DealImportDefaults,
  ): Promise<ImportPreviewResult> {
    const { validRows, errors } = await this.validateRows(
      rows,
      entityType,
      fieldMapping,
      organizationId,
      dealDefaults,
    );

    return {
      valid: validRows.length,
      invalid:
        errors.length > 0 ? new Set(errors.map((e) => e.rowNumber)).size : 0,
      preview: validRows.slice(0, 10).map((row) => ({ ...row.instance })),
      errors,
    };
  }

  async executeImport(
    rows: Record<string, unknown>[],
    entityType: DataImportEntityType,
    fieldMapping: FieldMappingDict,
    organizationId: string,
    userId: string,
    mappingName: string | undefined,
    dealDefaults?: DealImportDefaults,
  ): Promise<ImportExecuteResponseDto> {
    const { validRows, errors } = await this.validateRows(
      rows,
      entityType,
      fieldMapping,
      organizationId,
      dealDefaults,
    );

    if (errors.length > 0) {
      await this.dataImportRepository.create({
        organizationId,
        userId,
        entityType,
        recordCount: 0,
        status: 'FAILED',
        fieldMapping,
        mappingName,
        errorsSummary: `${new Set(errors.map((e) => e.rowNumber)).size} row(s) failed validation — no records were created.`,
        errorsDetail: errors as unknown as Prisma.InputJsonValue,
      });
      throw new UnprocessableEntityException({
        message: 'Import validation failed. No records were created.',
        errors,
      });
    }

    try {
      const recordCount = await this.prisma.$transaction(
        async (tx) => {
          for (const row of validRows) {
            await this.createOne(
              entityType,
              organizationId,
              userId,
              row.instance,
              tx,
            );
          }
          return validRows.length;
        },
        { timeout: IMPORT_TRANSACTION_TIMEOUT_MS },
      );

      const dataImport = await this.dataImportRepository.create({
        organizationId,
        userId,
        entityType,
        recordCount,
        status: 'SUCCESS',
        fieldMapping,
        mappingName,
      });

      return {
        dataImportId: dataImport.id,
        recordCount,
        status: 'SUCCESS',
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unknown error.';
      await this.dataImportRepository.create({
        organizationId,
        userId,
        entityType,
        recordCount: 0,
        status: 'FAILED',
        fieldMapping,
        mappingName,
        errorsSummary: `Import failed and was rolled back: ${reason}`,
      });
      throw new UnprocessableEntityException({
        message: 'Import failed and was rolled back. No records were created.',
        reason,
      });
    }
  }

  async getImportHistory(
    organizationId: string,
    query: QueryImportHistoryDto,
  ): Promise<PaginatedDataImportsResponseDto> {
    const { items, total } = await this.dataImportRepository.findManyPaginated(
      organizationId,
      { status: query.status, entityType: query.entityType },
      query.page,
      query.limit,
    );

    return PaginatedDataImportsResponseDto.build(
      items.map((item) => DataImportResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  private async validateOne(
    entityType: DataImportEntityType,
    normalized: Record<string, unknown>,
    organizationId: string,
    dealDefaults?: DealImportDefaults,
  ) {
    const result = await this.validateEntityShape(
      entityType,
      normalized,
      organizationId,
      dealDefaults,
    );
    if (!result.isValid) return result;

    // Sprint 17 (Custom Fields) integration: re-validates the row's
    // `customFields` object against this Organization's live
    // definitions BEFORE the row is ever reported "valid" in a preview
    // — otherwise a dry-run could show a row as importable that would
    // actually fail (inside the transaction) at execute time. `partial:
    // false` because import always CREATES a new record, so the same
    // required-field/default-filling rules `ContactsService.create`
    // itself applies also apply here — see `CustomFieldValidator`'s
    // doc comment.
    const customFieldsResult =
      await this.customFieldValidator.validateCustomFields(
        organizationId,
        entityType,
        normalized.customFields as Record<string, unknown> | undefined,
      );
    if (!customFieldsResult.valid) {
      return {
        isValid: false,
        instance: result.instance,
        errors: customFieldsResult.errors,
      };
    }
    // `ContactsService`/`CompaniesService`/`DealsService.create()`
    // re-runs this exact validation at execute time (nothing about
    // Contact/Company/Deal writes bypasses it) — replacing the instance's
    // raw, string-typed `customFields` with the coerced values here just
    // makes the PREVIEW response show correctly-typed data.
    result.instance.customFields = customFieldsResult.values;
    return result;
  }

  private async validateEntityShape(
    entityType: DataImportEntityType,
    normalized: Record<string, unknown>,
    organizationId: string,
    dealDefaults?: DealImportDefaults,
  ) {
    switch (entityType) {
      case 'CONTACT':
        return this.contactValidator.validate(normalized, organizationId);
      case 'COMPANY':
        return this.companyValidator.validate(normalized);
      case 'DEAL':
        if (!dealDefaults) {
          throw new UnprocessableEntityException(
            'Deal imports require defaultPipelineId and defaultStageId.',
          );
        }
        return this.dealValidator.validate(
          normalized,
          organizationId,
          dealDefaults,
        );
    }
  }

  private createOne(
    entityType: DataImportEntityType,
    organizationId: string,
    userId: string,
    instance: CreateContactDto | CreateCompanyDto | CreateDealDto,
    tx: PrismaTransactionClient,
  ): Promise<unknown> {
    switch (entityType) {
      case 'CONTACT':
        return this.contactsService.create(
          organizationId,
          userId,
          instance as CreateContactDto,
          { client: tx, emitEvents: false },
        );
      case 'COMPANY':
        return this.companiesService.create(
          organizationId,
          userId,
          instance as CreateCompanyDto,
          { client: tx, emitEvents: false },
        );
      case 'DEAL':
        return this.dealsService.create(
          organizationId,
          userId,
          instance as CreateDealDto,
          { client: tx, emitEvents: false },
        );
    }
  }
}
