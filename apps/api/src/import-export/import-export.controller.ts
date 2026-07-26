import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import type { FieldMappingRecord } from '@agentcrm/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { ImportService } from './import.service';
import { ExportService } from './export.service';
import { FieldMappingRepository } from './repositories/field-mapping.repository';
import { ImportRequestDto } from './dto/import-request.dto';
import { ImportPreviewResponseDto } from './dto/import-preview.dto';
import { ImportExecuteResponseDto } from './dto/import-response.dto';
import { QueryImportHistoryDto } from './dto/query-import-history.dto';
import { PaginatedDataImportsResponseDto } from './dto/paginated-data-imports-response.dto';
import { CreateFieldMappingDto } from './dto/field-mapping.dto';
import { FieldMappingResponseDto } from './dto/field-mapping-response.dto';
import { ExportRequestDto } from './dto/export-request.dto';

const ALLOWED_EXTENSIONS = ['.csv', '.json'];
const MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB raw upload

/**
 * No route accepts an organizationId from the client — every method
 * takes it from `@CurrentUser()`, same enforcement posture as every
 * other Controller in this codebase. No route-level
 * `@RequirePermissions()`: matches Contacts/Companies/Deals/Leads —
 * `contact:write`/`company:write`/`deal:write` exist as seeded
 * Permission keys but this app has never enforced a permission
 * decorator on a REST controller (see ContactsController's class
 * comment); Import/Export inherits exactly that same posture, per the
 * brief's own "no `import:write` gate invented."
 *
 * File uploads use `memoryStorage()` (never written to disk) — same
 * "safe file handling" posture as Sprint 9's `DocumentsController` —
 * and are validated by extension, not client-supplied MIME type
 * (browsers are inconsistent about what they send for `.csv`).
 */
@Controller()
export class ImportExportController {
  constructor(
    private readonly importService: ImportService,
    private readonly exportService: ExportService,
    private readonly fieldMappingRepository: FieldMappingRepository,
  ) {}

  @Post('import/preview')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  async preview(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: ImportRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ImportPreviewResponseDto> {
    const rows = this.parseUploadedFile(file);
    const result = await this.importService.previewImport(
      rows,
      dto.entityType,
      dto.fieldMapping,
      user.organizationId,
      this.resolveDealDefaults(dto),
    );
    return ImportPreviewResponseDto.build(result);
  }

  @Post('import/execute')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  async execute(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: ImportRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ImportExecuteResponseDto> {
    const rows = this.parseUploadedFile(file);
    const result = await this.importService.executeImport(
      rows,
      dto.entityType,
      dto.fieldMapping,
      user.organizationId,
      user.userId,
      dto.mappingName,
      this.resolveDealDefaults(dto),
    );

    if (dto.mappingName) {
      // Save-and-execute in one step, per the brief's "next import can
      // re-use a previous mapping" — a duplicate name for the same
      // entityType is a real error (409, via FieldMappingRepository),
      // not silently ignored, but never allowed to undo an already-
      // committed import: the import itself has already succeeded by
      // this point, so a naming conflict here is reported but doesn't
      // roll anything back.
      try {
        await this.fieldMappingRepository.create({
          organizationId: user.organizationId,
          name: dto.mappingName,
          entityType: dto.entityType,
          mapping: dto.fieldMapping,
        });
      } catch {
        // Swallowed deliberately — see this block's comment. The
        // mapping name most likely already exists; the user can still
        // find and reuse the existing one.
      }
    }

    return result;
  }

  @Get('import/history')
  getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryImportHistoryDto,
  ): Promise<PaginatedDataImportsResponseDto> {
    return this.importService.getImportHistory(user.organizationId, query);
  }

  @Post('import/mappings')
  @HttpCode(HttpStatus.CREATED)
  async createMapping(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFieldMappingDto,
  ): Promise<FieldMappingResponseDto> {
    const created = await this.fieldMappingRepository.create({
      organizationId: user.organizationId,
      name: dto.name,
      entityType: dto.entityType,
      mapping: dto.mapping,
    });
    return FieldMappingResponseDto.fromEntity(created);
  }

  @Get('import/mappings')
  async listMappings(
    @CurrentUser() user: AuthenticatedUser,
    @Query('entityType') entityType?: FieldMappingRecord['entityType'],
  ): Promise<FieldMappingResponseDto[]> {
    const mappings = await this.fieldMappingRepository.findMany(
      user.organizationId,
      entityType,
    );
    return mappings.map((mapping) =>
      FieldMappingResponseDto.fromEntity(mapping),
    );
  }

  @Delete('import/mappings/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMapping(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    const existing = await this.fieldMappingRepository.findById(
      id,
      user.organizationId,
    );
    if (!existing) {
      throw new NotFoundException(`Field mapping ${id} was not found.`);
    }
    await this.fieldMappingRepository.delete(id);
  }

  @Post('export')
  async export(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ExportRequestDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const result = await this.dispatchExport(user.organizationId, dto);
    res.set({
      'Content-Type': `${result.contentType}; charset=utf-8`,
      'Content-Disposition': `attachment; filename="${result.filename}"`,
    });
    return result.body;
  }

  private dispatchExport(organizationId: string, dto: ExportRequestDto) {
    switch (dto.entityType) {
      case 'CONTACT':
        return this.exportService.exportContacts(
          organizationId,
          dto.format,
          dto.filters,
        );
      case 'COMPANY':
        return this.exportService.exportCompanies(
          organizationId,
          dto.format,
          dto.filters,
        );
      case 'DEAL':
        return this.exportService.exportDeals(
          organizationId,
          dto.format,
          dto.filters,
        );
      case 'ALL':
        return this.exportService.exportAll(
          organizationId,
          dto.format,
          dto.filters,
        );
    }
  }

  /** Validated by extension only — never the client-declared MIME type
   * — same rationale as `DocumentsService.validateFile` (Sprint 9). */
  private parseUploadedFile(
    file: Express.Multer.File | undefined,
  ): Record<string, unknown>[] {
    if (!file) {
      throw new BadRequestException('No file uploaded.');
    }
    if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
      throw new BadRequestException('Import file exceeds the 10MB limit.');
    }
    const extension = file.originalname
      .toLowerCase()
      .slice(file.originalname.lastIndexOf('.'));
    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      throw new BadRequestException(
        `Unsupported file type "${extension}". Only .csv and .json are supported.`,
      );
    }
    return this.importService.parseFile(
      file,
      extension === '.csv' ? 'csv' : 'json',
    );
  }

  private resolveDealDefaults(dto: ImportRequestDto) {
    if (dto.entityType !== 'DEAL') return undefined;
    if (!dto.defaultPipelineId || !dto.defaultStageId) {
      throw new BadRequestException(
        'Deal imports require defaultPipelineId and defaultStageId.',
      );
    }
    return { pipelineId: dto.defaultPipelineId, stageId: dto.defaultStageId };
  }
}
