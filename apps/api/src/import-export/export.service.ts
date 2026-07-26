import { Injectable } from '@nestjs/common';
import { stringify } from 'csv-stringify/sync';
import type { CustomField } from '@prisma/client';
import type { Contact, Company, Deal, ExportFilters } from '@agentcrm/types';
import { ContactsService } from '../contacts/contacts.service';
import { CompaniesService } from '../companies/companies.service';
import { DealsService } from '../deals/deals.service';
import { CustomFieldValidator } from '../custom-fields/validators/custom-field.validator';

const EXPORT_PAGE_SIZE = 500;

type Flatten<T> = {
  columns: string[];
  row: (item: T) => Record<string, unknown>;
};

/** Appends one `customField_<name>` column per active definition — the
 * brief's "Export Contacts as CSV → custom fields appear as extra
 * columns." Column names use `name` (the stable JSON key), never
 * `label` (free-text and editable), so a re-import of this same file
 * maps back onto the same custom field via a `customFields.<name>`
 * FieldMapping target — see import-executor.util.ts's `mapFields`. */
function withCustomFieldColumns<
  T extends { customFields: Record<string, unknown> | null },
>(base: Flatten<T>, definitions: CustomField[]): Flatten<T> {
  if (definitions.length === 0) return base;
  const customColumns = definitions.map((def) => `customField_${def.name}`);
  return {
    columns: [...base.columns, ...customColumns],
    row: (item: T) => {
      const row = base.row(item);
      for (const def of definitions) {
        row[`customField_${def.name}`] = item.customFields?.[def.name] ?? '';
      }
      return row;
    },
  };
}

export interface ExportResult {
  /** e.g. "contacts-2026-07-26.csv" */
  filename: string;
  contentType: string;
  body: string;
}

/**
 * Read-only — every method here reuses the exact same
 * `ContactsService.findAll`/`CompaniesService.findAll`/
 * `DealsService.findAll` the list pages themselves call (same search/
 * status filtering, same Organization scoping), fetched in
 * `EXPORT_PAGE_SIZE`-row pages rather than one unbounded query — see
 * README.md "Import / Export §Performance considerations" for why
 * that's the large-dataset story here, and why `createdFrom`/
 * `createdTo` are applied in-memory on top of it rather than pushed
 * into a fourth Repository filter dimension this sprint didn't
 * otherwise need.
 */
@Injectable()
export class ExportService {
  constructor(
    private readonly contactsService: ContactsService,
    private readonly companiesService: CompaniesService,
    private readonly dealsService: DealsService,
    private readonly customFieldValidator: CustomFieldValidator,
  ) {}

  async exportContacts(
    organizationId: string,
    format: 'csv' | 'json',
    filters?: ExportFilters,
  ): Promise<ExportResult> {
    const rows = await this.fetchAll((page) =>
      this.contactsService.findAll(organizationId, {
        page,
        limit: EXPORT_PAGE_SIZE,
        search: filters?.search,
        status: filters?.status as Contact['status'] | undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      }),
    );
    const filtered = this.filterByDateRange(rows, filters);
    if (format !== 'csv') return this.toJsonResult('contacts', filtered);
    const definitions = await this.customFieldValidator.getActiveDefinitions(
      organizationId,
      'CONTACT',
    );
    return this.toCsvResult(
      'contacts',
      filtered,
      withCustomFieldColumns(flattenContact, definitions),
    );
  }

  async exportCompanies(
    organizationId: string,
    format: 'csv' | 'json',
    filters?: ExportFilters,
  ): Promise<ExportResult> {
    const rows = await this.fetchAll((page) =>
      this.companiesService.findAll(organizationId, {
        page,
        limit: EXPORT_PAGE_SIZE,
        search: filters?.search,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      }),
    );
    const filtered = this.filterByDateRange(rows, filters);
    if (format !== 'csv') return this.toJsonResult('companies', filtered);
    const definitions = await this.customFieldValidator.getActiveDefinitions(
      organizationId,
      'COMPANY',
    );
    return this.toCsvResult(
      'companies',
      filtered,
      withCustomFieldColumns(flattenCompany, definitions),
    );
  }

  async exportDeals(
    organizationId: string,
    format: 'csv' | 'json',
    filters?: ExportFilters,
  ): Promise<ExportResult> {
    const rows = await this.fetchAll((page) =>
      this.dealsService.findAll(organizationId, {
        page,
        limit: EXPORT_PAGE_SIZE,
        search: filters?.search,
        status: filters?.status as Deal['status'] | undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      }),
    );
    const filtered = this.filterByDateRange(rows, filters);
    if (format !== 'csv') return this.toJsonResult('deals', filtered);
    const definitions = await this.customFieldValidator.getActiveDefinitions(
      organizationId,
      'DEAL',
    );
    return this.toCsvResult(
      'deals',
      filtered,
      withCustomFieldColumns(flattenDeal, definitions),
    );
  }

  async exportAll(
    organizationId: string,
    format: 'csv' | 'json',
    filters?: ExportFilters,
  ): Promise<ExportResult> {
    const [contacts, companies, deals] = await Promise.all([
      this.exportContacts(organizationId, 'json', filters),
      this.exportCompanies(organizationId, 'json', filters),
      this.exportDeals(organizationId, 'json', filters),
    ]);

    const combined = {
      contacts: JSON.parse(contacts.body) as unknown,
      companies: JSON.parse(companies.body) as unknown,
      deals: JSON.parse(deals.body) as unknown,
    };

    if (format === 'json') {
      return {
        filename: `agentcrm-export-${this.today()}.json`,
        contentType: 'application/json',
        body: JSON.stringify(combined, null, 2),
      };
    }

    // CSV has no concept of "three entity types in one file" — the
    // honest equivalent is three CSV sections separated by a blank
    // line and a header comment, all in one downloadable file, rather
    // than silently picking one entity type or forcing three separate
    // downloads for what the user asked for as "All."
    const sections = [
      `# Contacts\n${stringify(combined.contacts as Record<string, unknown>[], { header: true, columns: flattenContact.columns })}`,
      `# Companies\n${stringify(combined.companies as Record<string, unknown>[], { header: true, columns: flattenCompany.columns })}`,
      `# Deals\n${stringify(combined.deals as Record<string, unknown>[], { header: true, columns: flattenDeal.columns })}`,
    ];

    return {
      filename: `agentcrm-export-${this.today()}.csv`,
      contentType: 'text/csv',
      body: sections.join('\n\n'),
    };
  }

  private async fetchAll<T>(
    fetchPage: (page: number) => Promise<{
      data: T[];
      meta: { hasNextPage: boolean };
    }>,
  ): Promise<T[]> {
    const rows: T[] = [];
    let page = 1;
    let hasNextPage = true;
    while (hasNextPage) {
      const result = await fetchPage(page);
      rows.push(...result.data);
      hasNextPage = result.meta.hasNextPage;
      page += 1;
    }
    return rows;
  }

  private filterByDateRange<T extends { createdAt: string }>(
    rows: T[],
    filters?: ExportFilters,
  ): T[] {
    if (!filters?.createdFrom && !filters?.createdTo) return rows;
    const from = filters.createdFrom ? new Date(filters.createdFrom) : null;
    const to = filters.createdTo ? new Date(filters.createdTo) : null;
    return rows.filter((row) => {
      const createdAt = new Date(row.createdAt);
      if (from && createdAt < from) return false;
      if (to && createdAt > to) return false;
      return true;
    });
  }

  private toCsvResult<T>(
    entityName: string,
    rows: T[],
    flatten: { columns: string[]; row: (item: T) => Record<string, unknown> },
  ): ExportResult {
    const body = stringify(rows.map(flatten.row), {
      header: true,
      columns: flatten.columns,
    });
    return {
      filename: `${entityName}-${this.today()}.csv`,
      contentType: 'text/csv',
      body,
    };
  }

  private toJsonResult<T>(entityName: string, rows: T[]): ExportResult {
    return {
      filename: `${entityName}-${this.today()}.json`,
      contentType: 'application/json',
      body: JSON.stringify(rows, null, 2),
    };
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }
}

// --- CSV flattening ---------------------------------------------------
//
// JSON export keeps every relationship as the real nested object the
// API already returns (company summary, tags array, createdBy) — no
// information is lost. CSV cannot represent nesting, so relationships
// are flattened to their id/name here: `companyId`+`companyName`
// instead of an embedded object, `tags` joined by "; ". This is the
// project's answer to "how does export handle relationships" — see
// README.md "Import / Export §Architectural decisions."

const flattenContact = {
  columns: [
    'id',
    'firstName',
    'lastName',
    'email',
    'phone',
    'jobTitle',
    'status',
    'source',
    'companyId',
    'companyName',
    'tags',
    'leadScore',
    'createdAt',
  ],
  row: (contact: Contact): Record<string, unknown> => ({
    id: contact.id,
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email ?? '',
    phone: contact.phone ?? '',
    jobTitle: contact.jobTitle ?? '',
    status: contact.status,
    source: contact.source ?? '',
    companyId: contact.companyId ?? '',
    companyName: contact.company?.name ?? '',
    tags: contact.tags.join('; '),
    leadScore: contact.leadScore ?? '',
    createdAt: contact.createdAt,
  }),
};

const flattenCompany = {
  columns: [
    'id',
    'name',
    'domain',
    'website',
    'email',
    'phone',
    'industry',
    'employeeCount',
    'annualRevenue',
    'city',
    'country',
    'tags',
    'createdAt',
  ],
  row: (company: Company): Record<string, unknown> => ({
    id: company.id,
    name: company.name,
    domain: company.domain ?? '',
    website: company.website ?? '',
    email: company.email ?? '',
    phone: company.phone ?? '',
    industry: company.industry ?? '',
    employeeCount: company.employeeCount ?? '',
    annualRevenue: company.annualRevenue ?? '',
    city: company.city ?? '',
    country: company.country ?? '',
    tags: company.tags.join('; '),
    createdAt: company.createdAt,
  }),
};

const flattenDeal = {
  columns: [
    'id',
    'name',
    'status',
    'priority',
    'value',
    'currency',
    'probability',
    'companyId',
    'companyName',
    'primaryContactId',
    'primaryContactName',
    'ownerName',
    'expectedCloseDate',
    'tags',
    'createdAt',
  ],
  row: (deal: Deal): Record<string, unknown> => ({
    id: deal.id,
    name: deal.name,
    status: deal.status,
    priority: deal.priority,
    value: deal.value ?? '',
    currency: deal.currency ?? '',
    probability: deal.probability ?? '',
    companyId: deal.companyId ?? '',
    companyName: deal.company?.name ?? '',
    primaryContactId: deal.primaryContactId ?? '',
    primaryContactName: deal.primaryContact
      ? `${deal.primaryContact.firstName} ${deal.primaryContact.lastName}`
      : '',
    ownerName: deal.owner.name,
    expectedCloseDate: deal.expectedCloseDate ?? '',
    tags: deal.tags.join('; '),
    createdAt: deal.createdAt,
  }),
};
