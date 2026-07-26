import { Injectable } from '@nestjs/common';
import { CreateCompanyDto } from '../../companies/dto/create-company.dto';
import { validateAgainstDto } from '../utils/validate-against-dto.util';
import type { CompanyRowValidationResult } from '../interfaces/import-result.interface';

/**
 * Validates one normalized row against `CreateCompanyDto` — the exact
 * class `POST /companies` validates against. No foreign keys on
 * Company (unlike Contact/Deal), so there's no lookup step here —
 * this is a thin, honest wrapper around `validateAgainstDto`, not
 * padding: keeping it as its own class (rather than calling
 * `validateAgainstDto` directly from `ImportService`) is what lets a
 * future Company-specific rule (e.g. Sprint 17's custom fields) land
 * here without touching the other two validators.
 */
@Injectable()
export class CompanyImportValidator {
  async validate(
    row: Record<string, unknown>,
  ): Promise<CompanyRowValidationResult> {
    return validateAgainstDto(CreateCompanyDto, row);
  }
}
