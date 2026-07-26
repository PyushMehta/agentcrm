import { Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AiLeadScoreResponse } from '@agentcrm/types';
import {
  LeadFilters,
  LeadSort,
  LeadWithRelations,
  LeadsRepository,
} from './repositories/leads.repository';
import { QueryLeadsDto } from './dto/query-leads.dto';
import { ConvertLeadDto } from './dto/convert-lead.dto';
import { LeadResponseDto } from './dto/lead-response.dto';
import { PaginatedLeadsResponseDto } from './dto/paginated-leads-response.dto';
import { scoreLeadWithRules } from './formatting/lead-score-formatter.util';
import { DealsService } from '../deals/deals.service';
import { ActivitiesService } from '../activities/activities.service';
import { AiService } from '../ai/ai.service';

const RECENT_ACTIVITY_LIMIT = 1; // only `meta.total` is needed, not the rows

/**
 * Owns Lead business rules — a "lead" is a Contact with `status: LEAD`
 * (no separate table, see README.md "Lead Management §Architectural
 * decisions"), so this Service sits alongside `ContactsService` rather
 * than depending on it: `LeadsRepository` reads/writes the same
 * `contacts` table directly for lead-specific concerns, while anything
 * that touches a Deal (`primaryContactId` linking) reuses
 * `DealsService` — never a second write path for Deal data.
 *
 * `contact:read`/`contact:write` cover every route here — no dedicated
 * Lead permission exists, per the brief's explicit "no new permissions."
 */
@Injectable()
export class LeadsService {
  constructor(
    private readonly leadsRepository: LeadsRepository,
    private readonly dealsService: DealsService,
    private readonly activitiesService: ActivitiesService,
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getLeads(
    organizationId: string,
    query: QueryLeadsDto,
  ): Promise<PaginatedLeadsResponseDto> {
    const filters: LeadFilters = {
      search: query.search,
      status: query.status,
      source: query.source,
      scoreMin: query.scoreMin,
      scoreMax: query.scoreMax,
    };
    const sort: LeadSort = { field: query.sortBy, order: query.sortOrder };

    const { items, total } = await this.leadsRepository.findManyPaginated(
      organizationId,
      filters,
      sort,
      query.page,
      query.limit,
    );

    return PaginatedLeadsResponseDto.build(
      items.map((item) => LeadResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async getLead(id: string, organizationId: string): Promise<LeadResponseDto> {
    const lead = await this.mustFindLead(id, organizationId);
    return LeadResponseDto.fromEntity(lead);
  }

  async updateLeadScore(
    id: string,
    organizationId: string,
    score: number,
  ): Promise<LeadResponseDto> {
    await this.mustFindLead(id, organizationId);
    await this.leadsRepository.updateLeadScore(id, score);
    const updated = await this.leadsRepository.findById(id, organizationId);
    return LeadResponseDto.fromEntity(updated!);
  }

  /**
   * Transitions a lead to an active Contact. `dealId`, when given, is
   * validated via `DealsService.assertBelongsToOrganization` (a 404 for
   * a foreign/nonexistent Deal, never a silent no-op) and then linked
   * through `DealsService.update` — the exact same write path `PATCH
   * /deals/:id` already uses, so this never duplicates Deal-update
   * business logic (tag handling, `DEAL_UPDATED` emission, etc.).
   *
   * A lead that reaches conversion with no score at all (never AI-
   * scored, never manually set) is given one now via
   * `scoreLeadWithRules` — a real, always-succeeding scoring pass,
   * never overwriting a score that already exists. See README.md "Lead
   * Management §Lead scoring flow" for why this, and not
   * `GET /ai/leads/:id/score`, is where the rule-based algorithm
   * actually runs by default.
   */
  async convertLead(
    id: string,
    organizationId: string,
    userId: string,
    dto: ConvertLeadDto,
  ): Promise<{ contact: LeadResponseDto; notification: string }> {
    const lead = await this.mustFindLead(id, organizationId);

    if (dto.dealId) {
      await this.dealsService.assertBelongsToOrganization(
        dto.dealId,
        organizationId,
      );
      await this.dealsService.update(dto.dealId, organizationId, userId, {
        primaryContactId: id,
      });
    }

    const backfillScore =
      lead.leadScore === null
        ? scoreLeadWithRules({
            source: lead.source,
            createdAt: lead.createdAt,
            email: lead.email,
            phone: lead.phone,
            tags: lead.tags.map((leadTag) => leadTag.tag.name),
          }).score
        : undefined;

    await this.leadsRepository.convertLead(id, backfillScore);
    const updated = await this.leadsRepository.findById(id, organizationId);
    const response = LeadResponseDto.fromEntity(updated!);

    await this.notifyLeadConverted(organizationId, userId, response);

    return { contact: response, notification: 'Lead converted to Active' };
  }

  /**
   * Backs `GET /ai/leads/:id/score` — an AI attempt ONLY, never a
   * silent rule-based substitution. `status: 'unavailable'` on any AI
   * failure (unconfigured provider, timeout, malformed output) is the
   * correct, honest response here — exactly the same contract every
   * other `GET /ai/*` endpoint in this codebase already has (see
   * `AiSummaryController`/`AiSalesController`). Never writes to
   * `Contact.leadScore` — the caller must `PATCH /leads/:id/score` to
   * persist a score it likes.
   */
  async getAiScore(
    id: string,
    organizationId: string,
  ): Promise<AiLeadScoreResponse> {
    const lead = await this.mustFindLead(id, organizationId);

    const recentActivity = await this.activitiesService.getContactTimeline(
      id,
      organizationId,
      { page: 1, limit: RECENT_ACTIVITY_LIMIT },
    );

    const ageDays = Math.floor(
      (Date.now() - lead.createdAt.getTime()) / (24 * 60 * 60 * 1000),
    );

    return this.aiService.generateLeadScore(
      'lead-scoring',
      {
        contactName: `${lead.firstName} ${lead.lastName}`,
        companyName: lead.company?.name ?? 'No company on file',
        source: lead.source ?? 'unknown',
        hasEmail: lead.email ? 'yes' : 'no',
        hasPhone: lead.phone ? 'yes' : 'no',
        daysOld: String(ageDays),
        tags: lead.tags.map((leadTag) => leadTag.tag.name).join(', ') || 'none',
        recentActivityCount: String(recentActivity.meta.total),
      },
      { entityType: 'contact', entityId: id },
    );
  }

  private async mustFindLead(
    id: string,
    organizationId: string,
  ): Promise<LeadWithRelations> {
    const lead = await this.leadsRepository.findLead(id, organizationId);
    if (!lead) {
      throw new NotFoundException(`Lead ${id} was not found.`);
    }
    return lead;
  }

  /** Never allowed to throw back into the caller — same "notification
   * failures must never break a real feature" rule every other
   * `emitWorkflowEvent`-shaped method in this codebase follows (see
   * Sprint 14's `NotificationDeliveryService`, which is what actually
   * reacts to this event). */
  private async notifyLeadConverted(
    organizationId: string,
    userId: string,
    contact: LeadResponseDto,
  ): Promise<void> {
    try {
      await this.eventEmitter.emitAsync('LEAD_CONVERTED', {
        organizationId,
        userId,
        event: 'LEAD_CONVERTED',
        entityType: 'contact',
        entityId: contact.id,
        context: { contactName: `${contact.firstName} ${contact.lastName}` },
      });
    } catch {
      // Swallowed deliberately — see this method's doc comment.
    }
  }
}
