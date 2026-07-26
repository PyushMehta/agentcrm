import { Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { CreateContactDto } from '../../contacts/dto/create-contact.dto';
import { CompaniesService } from '../../companies/companies.service';
import { validateAgainstDto } from '../utils/validate-against-dto.util';
import type {
  ContactRowValidationResult,
  RowValidationResult,
} from '../interfaces/import-result.interface';

/**
 * Validates one normalized row against `CreateContactDto` — the exact
 * class `POST /contacts` validates against (see
 * `validateAgainstDto`'s doc comment). The only thing this class adds
 * on top of that shared validation is resolving a free-text `companyId`
 * cell ("Acme Inc") into a real UUID via
 * `CompaniesService.findIdByName` before the DTO ever sees it — a
 * lookup, not a parallel validation rule.
 */
@Injectable()
export class ContactImportValidator {
  constructor(private readonly companiesService: CompaniesService) {}

  async validate(
    row: Record<string, unknown>,
    organizationId: string,
  ): Promise<ContactRowValidationResult> {
    const resolved = { ...row };
    const lookupErrors: RowValidationResult<CreateContactDto>['errors'] = [];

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

    const dtoResult = await validateAgainstDto(CreateContactDto, resolved);
    return {
      isValid: dtoResult.isValid && lookupErrors.length === 0,
      instance: dtoResult.instance,
      errors: [...lookupErrors, ...dtoResult.errors],
    };
  }
}
