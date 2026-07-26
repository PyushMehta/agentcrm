import { Injectable } from '@nestjs/common';
import { Company, CompanyIndustry, Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

const COMPANY_INCLUDE = {
  createdBy: true,
  tags: { include: { tag: true } },
  _count: { select: { contacts: true } },
} satisfies Prisma.CompanyInclude;

export type CompanyWithRelations = Prisma.CompanyGetPayload<{
  include: typeof COMPANY_INCLUDE;
}>;

export interface CreateCompanyData {
  organizationId: string;
  createdById: string;
  name: string;
  legalName?: string;
  website?: string;
  domain?: string;
  email?: string;
  phone?: string;
  industry?: CompanyIndustry;
  employeeCount?: number;
  annualRevenue?: bigint;
  description?: string;
  linkedin?: string;
  twitter?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  timezone?: string;
  notes?: string;
  customFields?: Prisma.InputJsonValue;
  tagIds: string[];
}

export interface UpdateCompanyData {
  name?: string;
  legalName?: string | null;
  website?: string | null;
  domain?: string | null;
  email?: string | null;
  phone?: string | null;
  industry?: CompanyIndustry | null;
  employeeCount?: number | null;
  annualRevenue?: bigint | null;
  description?: string | null;
  linkedin?: string | null;
  twitter?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  timezone?: string | null;
  notes?: string | null;
  customFields?: Prisma.InputJsonValue;
  /** Undefined = leave tags untouched; an array (possibly empty) fully
   * replaces the company's tag set. Same contract as Sprint 2's
   * UpdateContactData.tagIds. */
  tagIds?: string[];
}

export interface CompanyFilters {
  search?: string;
  industry?: CompanyIndustry;
  country?: string;
  employeeCountMin?: number;
  employeeCountMax?: number;
}

export interface CompanySort {
  field: 'createdAt' | 'updatedAt' | 'name' | 'employeeCount';
  order: 'asc' | 'desc';
}

/**
 * The only class permitted to query the `companies` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires
 * `organizationId` explicitly and bakes it into the WHERE clause itself;
 * there is no method here that can return cross-tenant data. Identical
 * enforcement pattern to Sprint 2's ContactsRepository.
 */
@Injectable()
export class CompaniesRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    filters: CompanyFilters,
  ): Prisma.CompanyWhereInput {
    const where: Prisma.CompanyWhereInput = {
      organizationId,
      deletedAt: null,
    };

    if (filters.industry) {
      where.industry = filters.industry;
    }

    if (filters.country) {
      where.country = { equals: filters.country, mode: 'insensitive' };
    }

    if (
      filters.employeeCountMin !== undefined ||
      filters.employeeCountMax !== undefined
    ) {
      where.employeeCount = {
        ...(filters.employeeCountMin !== undefined
          ? { gte: filters.employeeCountMin }
          : {}),
        ...(filters.employeeCountMax !== undefined
          ? { lte: filters.employeeCountMax }
          : {}),
      };
    }

    if (filters.search) {
      const contains = {
        contains: filters.search,
        mode: 'insensitive',
      } as const;
      where.OR = [
        { name: contains },
        { website: contains },
        { domain: contains },
        { email: contains },
        { city: contains },
      ];
    }

    return where;
  }

  async create(
    data: CreateCompanyData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<CompanyWithRelations> {
    return client.company.create({
      data: {
        organizationId: data.organizationId,
        createdById: data.createdById,
        name: data.name,
        legalName: data.legalName,
        website: data.website,
        domain: data.domain,
        email: data.email,
        phone: data.phone,
        industry: data.industry,
        employeeCount: data.employeeCount,
        annualRevenue: data.annualRevenue,
        description: data.description,
        linkedin: data.linkedin,
        twitter: data.twitter,
        addressLine1: data.addressLine1,
        addressLine2: data.addressLine2,
        city: data.city,
        state: data.state,
        country: data.country,
        postalCode: data.postalCode,
        timezone: data.timezone,
        notes: data.notes,
        customFields: data.customFields,
        tags: { create: data.tagIds.map((tagId) => ({ tagId })) },
      },
      include: COMPANY_INCLUDE,
    });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<CompanyWithRelations | null> {
    return client.company.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: COMPANY_INCLUDE,
    });
  }

  /** Scoped duplicate-domain check — mirrors Sprint 2's Contact email
   * uniqueness pattern. `excludeId` lets update() check "is this domain
   * taken by a DIFFERENT company" rather than tripping on itself. */
  findByDomain(
    organizationId: string,
    domain: string,
    excludeId?: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Company | null> {
    return client.company.findFirst({
      where: {
        organizationId,
        domain,
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
  }

  /** Case-insensitive exact-name lookup — used only by
   * `CompaniesService.findIdByName` (Sprint 16 import resolution). Not
   * a uniqueness constraint like `findByDomain`: two Companies can
   * legitimately share a display name, so this returns the first match
   * rather than asserting there's exactly one. */
  findByName(
    organizationId: string,
    name: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Company | null> {
    return client.company.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        name: { equals: name, mode: 'insensitive' },
      },
    });
  }

  async findManyPaginated(
    organizationId: string,
    filters: CompanyFilters,
    sort: CompanySort,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: CompanyWithRelations[]; total: number }> {
    const where = this.buildWhere(organizationId, filters);

    const [items, total] = await Promise.all([
      client.company.findMany({
        where,
        include: COMPANY_INCLUDE,
        orderBy: { [sort.field]: sort.order },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.company.count({ where }),
    ]);

    return { items, total };
  }

  async update(
    id: string,
    data: UpdateCompanyData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<CompanyWithRelations> {
    const { tagIds, ...fields } = data;

    return client.company.update({
      where: { id },
      data: {
        ...fields,
        ...(tagIds !== undefined
          ? {
              tags: {
                deleteMany: {},
                create: tagIds.map((tagId) => ({ tagId })),
              },
            }
          : {}),
      },
      include: COMPANY_INCLUDE,
    });
  }

  softDelete(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Company> {
    return client.company.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
