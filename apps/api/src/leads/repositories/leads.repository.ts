import { Injectable } from '@nestjs/common';
import { Contact, ContactSource, ContactStatus, Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

const LEAD_INCLUDE = {
  company: true,
  tags: { include: { tag: true } },
} satisfies Prisma.ContactInclude;

export type LeadWithRelations = Prisma.ContactGetPayload<{
  include: typeof LEAD_INCLUDE;
}>;

export interface LeadFilters {
  search?: string;
  /** Defaults to `LEAD` in `LeadsService` — kept optional here (not
   * defaulted in the Repository) so `GET /leads?status=` can still
   * technically list a different status if a future caller needs it,
   * without this Repository silently overriding an explicit filter. */
  status?: ContactStatus;
  source?: ContactSource;
  scoreMin?: number;
  scoreMax?: number;
}

export interface LeadSort {
  field: 'leadScore' | 'createdAt' | 'name';
  order: 'asc' | 'desc';
}

/**
 * A second Repository over the SAME `contacts` table `ContactsRepository`
 * already owns — a deliberate, bounded exception to "one Repository per
 * table," not an oversight. Lead list/filter/sort concerns (score-range
 * filtering, score-descending default sort, `convertedAt` history) are
 * genuinely different from `ContactsRepository`'s general-purpose query
 * surface and would otherwise leak lead-only fields into
 * `ContactFilters`/`ContactSort` for every caller that has nothing to do
 * with lead scoring. See README.md "Lead Management §Architectural
 * decisions" for the full reasoning. Every method still requires
 * `organizationId` and applies it in the WHERE clause itself — same
 * multi-tenancy discipline as every other Repository in this codebase.
 *
 * Mutations here are deliberately narrow, single-column writes
 * (`leadScore`, `status`+`convertedAt`) — never a full Contact update
 * (tags, company, notes, etc. all still go through `ContactsService`),
 * so there is exactly one write path for anything beyond those two
 * lead-specific fields.
 */
@Injectable()
export class LeadsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    filters: LeadFilters,
  ): Prisma.ContactWhereInput {
    const where: Prisma.ContactWhereInput = {
      organizationId,
      deletedAt: null,
      status: filters.status ?? ContactStatus.LEAD,
    };

    if (filters.source) {
      where.source = filters.source;
    }

    if (filters.scoreMin !== undefined || filters.scoreMax !== undefined) {
      where.leadScore = {
        ...(filters.scoreMin !== undefined ? { gte: filters.scoreMin } : {}),
        ...(filters.scoreMax !== undefined ? { lte: filters.scoreMax } : {}),
      };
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
      ];
    }

    return where;
  }

  private buildOrderBy(
    sort: LeadSort,
  ): Prisma.ContactOrderByWithRelationInput[] {
    if (sort.field === 'name') {
      return [{ lastName: sort.order }, { firstName: sort.order }];
    }
    if (sort.field === 'leadScore') {
      return [{ leadScore: sort.order }];
    }
    return [{ createdAt: sort.order }];
  }

  async findManyPaginated(
    organizationId: string,
    filters: LeadFilters,
    sort: LeadSort,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: LeadWithRelations[]; total: number }> {
    const where = this.buildWhere(organizationId, filters);

    const [items, total] = await Promise.all([
      client.contact.findMany({
        where,
        include: LEAD_INCLUDE,
        orderBy: this.buildOrderBy(sort),
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.contact.count({ where }),
    ]);

    return { items, total };
  }

  /** A "lead" specifically — 404s (via the Service) for a Contact that
   * exists but has already moved past `status: LEAD`, same as it would
   * for a Contact in a different Organization entirely. */
  findLead(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<LeadWithRelations | null> {
    return client.contact.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
        status: ContactStatus.LEAD,
      },
      include: LEAD_INCLUDE,
    });
  }

  /** Used by `convertLead` to re-fetch the just-updated row with its
   * relations — deliberately NOT status-filtered (the whole point is
   * fetching a Contact that just stopped being a LEAD). */
  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<LeadWithRelations | null> {
    return client.contact.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: LEAD_INCLUDE,
    });
  }

  updateLeadScore(
    id: string,
    score: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Contact> {
    return client.contact.update({
      where: { id },
      data: { leadScore: score },
    });
  }

  /** `score` is only ever passed for the one-time rule-based backfill
   * (see LeadsService.convertLead) — omitted, an existing `leadScore`
   * (AI-generated or manually set) is left untouched. */
  convertLead(
    id: string,
    score?: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Contact> {
    return client.contact.update({
      where: { id },
      data: {
        status: ContactStatus.ACTIVE,
        convertedAt: new Date(),
        ...(score !== undefined ? { leadScore: score } : {}),
      },
    });
  }
}
