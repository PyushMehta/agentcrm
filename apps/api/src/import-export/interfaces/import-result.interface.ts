import type { CreateContactDto } from '../../contacts/dto/create-contact.dto';
import type { CreateCompanyDto } from '../../companies/dto/create-company.dto';
import type { CreateDealDto } from '../../deals/dto/create-deal.dto';
import type { DtoFieldError } from '../utils/validate-against-dto.util';

/** What each `*ImportValidator.validate()` returns for one row — the
 * validated, ready-to-`create()` DTO instance on success, or the field
 * errors that made it invalid. `rowNumber` is attached by
 * `ImportService` (the validator itself only ever sees one row at a
 * time and doesn't know its position in the file). */
export interface RowValidationResult<T> {
  isValid: boolean;
  instance: T;
  errors: DtoFieldError[];
}

export type ContactRowValidationResult = RowValidationResult<CreateContactDto>;
export type CompanyRowValidationResult = RowValidationResult<CreateCompanyDto>;
export type DealRowValidationResult = RowValidationResult<CreateDealDto>;

/** Only meaningful for DEAL imports — see DealImportValidator. A CSV
 * row very rarely carries a valid pipelineId/stageId UUID, so the
 * import request supplies one default pair, applied to every row that
 * doesn't map its own. */
export interface DealImportDefaults {
  pipelineId: string;
  stageId: string;
}
