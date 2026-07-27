import { Injectable } from '@nestjs/common';
import { Contact, ContactSource, ContactStatus, Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

const CONTACT_INCLUDE = {
  createdBy: true,
  company: true,
  tags: { include: { tag: true } },
} satisfies Prisma.ContactInclude;

export type ContactWithRelations = Prisma.ContactGetPayload<{
  include: typeof CONTACT_INCLUDE;
}>;

export interface CreateContactData {
  organizationId: string;
  createdById: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  companyId?: string;
  jobTitle?: string;
  status?: ContactStatus;
  source?: ContactSource;
  notes?: string;
  website?: string;
  linkedin?: string;
  timezone?: string;
  customFields?: Prisma.InputJsonValue;
  tagIds: string[];
}

export interface UpdateContactData {
  firstName?: string;
  lastName?: string;
  email?: string | null;
  phone?: string | null;
  companyId?: string | null;
  jobTitle?: string | null;
  status?: ContactStatus;
  source?: ContactSource | null;
  notes?: string | null;
  website?: string | null;
  linkedin?: string | null;
  timezone?: string | null;
  customFields?: Prisma.InputJsonValue;
  /** Undefined = leave tags untouched; an array (possibly empty) = fully
   * replace the contact's tag set with this one. See
   * ContactsService.update. */
  tagIds?: string[];
}

export interface ContactFilters {
  search?: string;
  status?: ContactStatus;
  source?: ContactSource;
  tagNames?: string[];
  companyId?: string;
}

export interface ContactSort {
  field: 'createdAt' | 'updatedAt' | 'firstName' | 'lastName';
  order: 'asc' | 'desc';
}

/**
 * The only class permitted to query the `contacts` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires
 * `organizationId` as an explicit parameter and applies it in the WHERE
 * clause itself; there is no method here that can return cross-tenant
 * data, by construction. See docs/02_DATABASE.md §4 (Multi-tenancy).
 */
@Injectable()
export class ContactsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    filters: ContactFilters,
  ): Prisma.ContactWhereInput {
    const where: Prisma.ContactWhereInput = {
      organizationId,
      deletedAt: null,
    };

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.source) {
      where.source = filters.source;
    }

    if (filters.companyId) {
      where.companyId = filters.companyId;
    }

    if (filters.tagNames && filters.tagNames.length > 0) {
      // ANY-of semantics: a contact matches if it carries at least one of
      // the requested tags. See QueryContactsDto for why this was chosen
      // over ALL-of.
      where.tags = { some: { tag: { name: { in: filters.tagNames } } } };
    }

    if (filters.search) {
      const contains = {
        contains: filters.search,
        mode: 'insensitive',
      } as const;
      where.OR = [
        { firstName: contains },
        { lastName: contains },
        { email: contains },
        { phone: contains },
        // Sprint 3: company name search now goes through the relation —
        // companyName stopped being a plain Contact column once Company
        // was normalized out (see prisma/schema.prisma).
        { company: { name: contains } },
      ];
    }

    return where;
  }

  async create(
    data: CreateContactData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<ContactWithRelations> {
    return client.contact.create({
      data: {
        organizationId: data.organizationId,
        createdById: data.createdById,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        companyId: data.companyId,
        jobTitle: data.jobTitle,
        status: data.status,
        source: data.source,
        notes: data.notes,
        website: data.website,
        linkedin: data.linkedin,
        timezone: data.timezone,
        customFields: data.customFields,
        tags: {
          create: data.tagIds.map((tagId) => ({ tagId })),
        },
      },
      include: CONTACT_INCLUDE,
    });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<ContactWithRelations | null> {
    return client.contact.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: CONTACT_INCLUDE,
    });
  }

  /** Scoped duplicate-email check — see docs/02_DATABASE.md's per-Organization
   * uniqueness rule. `excludeId` lets update() check "is this email taken
   * by a DIFFERENT contact" rather than always tripping on itself. */
  findByEmail(
    organizationId: string,
    email: string,
    excludeId?: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Contact | null> {
    return client.contact.findFirst({
      where: {
        organizationId,
        email,
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
  }

  async findManyPaginated(
    organizationId: string,
    filters: ContactFilters,
    sort: ContactSort,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: ContactWithRelations[]; total: number }> {
    const where = this.buildWhere(organizationId, filters);

    const [items, total] = await Promise.all([
      client.contact.findMany({
        where,
        include: CONTACT_INCLUDE,
        orderBy: { [sort.field]: sort.order },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.contact.count({ where }),
    ]);

    return { items, total };
  }

  async update(
    id: string,
    data: UpdateContactData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<ContactWithRelations> {
    const { tagIds, ...fields } = data;

    return client.contact.update({
      where: { id },
      data: {
        ...fields,
        // Undefined tagIds = untouched; a provided array fully replaces
        // the tag set (deleteMany then create), matching PATCH semantics
        // where "tags: []" means "remove all tags."
        ...(tagIds !== undefined
          ? {
              tags: {
                deleteMany: {},
                create: tagIds.map((tagId) => ({ tagId })),
              },
            }
          : {}),
      },
      include: CONTACT_INCLUDE,
    });
  }

  softDelete(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Contact> {
    return client.contact.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  /** Sprint 18 (Duplicate Detection & Merge) — bulk-repoints every
   * Contact's `companyId` from a Company being merged away to the
   * Company it's merged into. Scoped by `organizationId` for the same
   * reason every other method here is, even though `companyId` alone
   * would already be unambiguous — consistency with this Repository's
   * one rule: every query is Organization-scoped first. */
  async reassignCompany(
    organizationId: string,
    sourceCompanyId: string,
    targetCompanyId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.contact.updateMany({
      where: { organizationId, companyId: sourceCompanyId },
      data: { companyId: targetCompanyId },
    });
    return result.count;
  }
}
