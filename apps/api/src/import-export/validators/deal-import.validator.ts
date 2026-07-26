import { Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { CreateDealDto } from '../../deals/dto/create-deal.dto';
import { CompaniesService } from '../../companies/companies.service';
import { ContactsService } from '../../contacts/contacts.service';
import { validateAgainstDto } from '../utils/validate-against-dto.util';
import type {
  DealImportDefaults,
  DealRowValidationResult,
  RowValidationResult,
} from '../interfaces/import-result.interface';

/**
 * Validates one normalized row against `CreateDealDto` — the "trickier"
 * one the brief calls out, because a Deal's `pipelineId`/`stageId` are
 * required and a CSV almost never carries valid UUIDs for either. This
 * sprint's resolution (see README.md "Import / Export §Architectural
 * decisions"): the import request supplies one `DealImportDefaults`
 * pair, applied to every row that doesn't map its own valid
 * `pipelineId`/`stageId` — there is deliberately no per-row "Stage
 * Name" resolution in this sprint. `companyId`/`primaryContactId` get
 * the same free-text-to-UUID lookup treatment as
 * `ContactImportValidator` (by name and by email, respectively).
 */
@Injectable()
export class DealImportValidator {
  constructor(
    private readonly companiesService: CompaniesService,
    private readonly contactsService: ContactsService,
  ) {}

  async validate(
    row: Record<string, unknown>,
    organizationId: string,
    defaults: DealImportDefaults,
  ): Promise<DealRowValidationResult> {
    const resolved = { ...row };
    const lookupErrors: RowValidationResult<CreateDealDto>['errors'] = [];

    if (!isUuidString(resolved.pipelineId)) {
      resolved.pipelineId = defaults.pipelineId;
    }
    if (!isUuidString(resolved.stageId)) {
      resolved.stageId = defaults.stageId;
    }

    if (
      typeof resolved.companyId === 'string' &&
      resolved.companyId.length > 0 &&
      !isUUID(resolved.companyId, '4')
    ) {
      const companyName = resolved.companyId;
      const companyId = await this.companiesService.findIdByName(
        organizationId,
        companyName,
      );
      if (companyId) {
        resolved.companyId = companyId;
      } else {
        lookupErrors.push({
          field: 'companyId',
          reason: `Company "${companyName}" was not found in this organization.`,
        });
        delete resolved.companyId;
      }
    }

    if (
      typeof resolved.primaryContactId === 'string' &&
      resolved.primaryContactId.length > 0 &&
      !isUUID(resolved.primaryContactId, '4')
    ) {
      const contactEmail = resolved.primaryContactId;
      const contactId = await this.contactsService.findIdByEmailAddress(
        organizationId,
        contactEmail,
      );
      if (contactId) {
        resolved.primaryContactId = contactId;
      } else {
        lookupErrors.push({
          field: 'primaryContactId',
          reason: `Contact with email "${contactEmail}" was not found in this organization.`,
        });
        delete resolved.primaryContactId;
      }
    }

    const dtoResult = await validateAgainstDto(CreateDealDto, resolved);
    return {
      isValid: dtoResult.isValid && lookupErrors.length === 0,
      instance: dtoResult.instance,
      errors: [...lookupErrors, ...dtoResult.errors],
    };
  }
}

function isUuidString(value: unknown): value is string {
  return typeof value === 'string' && isUUID(value, '4');
}
