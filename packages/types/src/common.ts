/**
 * Generic shapes with no domain attachment — pagination and sort order,
 * shared by every list endpoint (Contacts, Companies, and whatever comes
 * next). Kept separate from contacts.ts/companies.ts specifically so
 * those two can reference each other's summary types without a circular
 * import.
 */

export type SortOrder = 'asc' | 'desc';

export interface PaginationMeta {
  total: number;
  totalPages: number;
  currentPage: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: PaginationMeta;
}
