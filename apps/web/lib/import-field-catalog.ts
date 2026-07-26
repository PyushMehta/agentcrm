import type { DataImportEntityType } from '@agentcrm/types';

/**
 * The importable CRM field NAMES for each entity type, for the field-
 * mapping UI's target dropdown only — never a validation source. The
 * real, authoritative rules for each field (required vs. optional,
 * format, enum values) live entirely server-side in
 * CreateContactDto/CreateCompanyDto/CreateDealDto (see
 * ImportService/`*ImportValidator`) — this list exists purely so a user
 * has something to pick from before ever submitting anything.
 */
export const IMPORT_TARGET_FIELDS: Record<DataImportEntityType, string[]> = {
  CONTACT: [
    'firstName',
    'lastName',
    'email',
    'phone',
    'jobTitle',
    'status',
    'source',
    'companyId',
    'notes',
    'website',
    'linkedin',
    'timezone',
    'tags',
  ],
  COMPANY: [
    'name',
    'legalName',
    'website',
    'domain',
    'email',
    'phone',
    'industry',
    'employeeCount',
    'annualRevenue',
    'description',
    'linkedin',
    'twitter',
    'addressLine1',
    'addressLine2',
    'city',
    'state',
    'country',
    'postalCode',
    'timezone',
    'notes',
    'tags',
  ],
  DEAL: [
    'name',
    'description',
    'value',
    'currency',
    'probability',
    'expectedCloseDate',
    'priority',
    'companyId',
    'primaryContactId',
    'tags',
  ],
};

/** `companyId`/`primaryContactId` accept a free-text name/email on
 * import (resolved server-side — see ContactImportValidator/
 * DealImportValidator), so the mapping UI labels them accordingly
 * rather than implying a raw UUID is expected. */
export const IMPORT_FIELD_LABELS: Record<string, string> = {
  companyId: 'Company (name)',
  primaryContactId: 'Primary Contact (email)',
};

export function importFieldLabel(field: string): string {
  return IMPORT_FIELD_LABELS[field] ?? field;
}
