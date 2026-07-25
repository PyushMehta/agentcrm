import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  AiEmailDraftResponse,
  AiRecommendationResponse,
} from '@agentcrm/types';
import { DealsService } from '../deals/deals.service';
import { PipelinesService } from '../pipelines/pipelines.service';
import { ContactsService } from '../contacts/contacts.service';
import { ActivitiesService } from '../activities/activities.service';
import { AiService } from '../ai/ai.service';
import {
  formatActivitiesForPrompt,
  formatDealsForPrompt,
  formatDealValue,
  formatExpectedCloseDate,
} from './formatting';
import { notifySalesInsightGenerated } from './notify-sales-generated.util';

// "Limit context. Maximum: 5 activities, 5 deals" — Sprint 8 brief.
const RECENT_ACTIVITY_LIMIT = 5;
const RECENT_DEALS_LIMIT = 5;

/**
 * The one business-layer service for every AI Sales Assistant feature —
 * deliberately a single class with five public methods, not five
 * services like Sprint 7's `AiSummaryModule` (that module has five
 * genuinely distinct context shapes; this sprint's four deal-scoped
 * features share one context shape almost entirely, see
 * `buildDealContext`, so one class with small per-feature wrappers is
 * the honest structure, not five thin classes that would just delegate
 * to a shared free function anyway).
 *
 * Every method's shape: gather real CRM data via existing Services (never
 * a Repository, never a Provider), then hand it to `AiService`. This
 * class cannot reach `ModelRouterService` or any `AIProvider` — the only
 * AI-layer class it knows about is `AiService`, exactly as
 * docs/04_ARCHITECTURE.md §6 and this sprint's brief require.
 */
@Injectable()
export class SalesAssistantService {
  constructor(
    private readonly dealsService: DealsService,
    private readonly pipelinesService: PipelinesService,
    private readonly contactsService: ContactsService,
    private readonly activitiesService: ActivitiesService,
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getNextAction(
    dealId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiRecommendationResponse> {
    const variables = await this.buildDealContext(dealId, organizationId);
    const result = await this.aiService.generateRecommendation(
      'deal-next-action',
      variables,
      {
        entityType: 'deal',
        entityId: dealId,
      },
    );
    await notifySalesInsightGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'deal',
      dealId,
      'Next Best Action',
      result,
    );
    return result;
  }

  async getCoaching(
    dealId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiRecommendationResponse> {
    const variables = await this.buildDealContext(dealId, organizationId);
    const result = await this.aiService.generateRecommendation(
      'deal-coaching',
      variables,
      {
        entityType: 'deal',
        entityId: dealId,
      },
    );
    await notifySalesInsightGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'deal',
      dealId,
      'Sales Coaching',
      result,
    );
    return result;
  }

  async getFollowUpSuggestion(
    dealId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiRecommendationResponse> {
    const variables = await this.buildDealContext(dealId, organizationId);
    const result = await this.aiService.generateRecommendation(
      'deal-followup',
      variables,
      {
        entityType: 'deal',
        entityId: dealId,
      },
    );
    await notifySalesInsightGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'deal',
      dealId,
      'Follow-up Suggestion',
      result,
    );
    return result;
  }

  async getRiskAnalysis(
    dealId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiRecommendationResponse> {
    const variables = await this.buildDealContext(dealId, organizationId);
    const result = await this.aiService.generateRecommendation(
      'deal-risk-analysis',
      variables,
      {
        entityType: 'deal',
        entityId: dealId,
      },
    );
    await notifySalesInsightGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'deal',
      dealId,
      'Risk Analysis',
      result,
    );
    return result;
  }

  async getFollowUpEmail(
    contactId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiEmailDraftResponse> {
    const variables = await this.buildContactEmailContext(
      contactId,
      organizationId,
    );
    const result = await this.aiService.generateEmailDraft(
      'contact-followup-email',
      variables,
      {
        entityType: 'contact',
        entityId: contactId,
      },
    );
    await notifySalesInsightGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'contact',
      contactId,
      'Follow-up Email Draft',
      result,
    );
    return result;
  }

  /**
   * Shared by all four deal-scoped recommendations. Reuses
   * `DealsService.findOne` (Sprint 5), `PipelinesService.findOne` (for
   * the Stage's name — `DealResponseDto` only carries `stageId`, same
   * gap `DealSummaryService` hits in Sprint 7), and
   * `ActivitiesService.getDealTimeline` (capped at 5, per this sprint's
   * performance budget). `contactTitle` needs its own
   * `ContactsService.findOne` call because `Deal.primaryContact`'s
   * embedded summary (`{id, firstName, lastName, email}`) doesn't carry
   * `jobTitle` — see `deals.repository.ts`'s `DEAL_INCLUDE`.
   */
  private async buildDealContext(
    dealId: string,
    organizationId: string,
  ): Promise<Record<string, string>> {
    const deal = await this.dealsService.findOne(dealId, organizationId);

    const [pipeline, timeline, contactTitle] = await Promise.all([
      this.pipelinesService.findOne(deal.pipelineId, organizationId),
      this.activitiesService.getDealTimeline(dealId, organizationId, {
        page: 1,
        limit: RECENT_ACTIVITY_LIMIT,
      }),
      this.resolveContactTitle(deal.primaryContact?.id, organizationId),
    ]);

    const stage = pipeline.stages.find((s) => s.id === deal.stageId);

    return {
      dealName: deal.name,
      pipelineName: pipeline.name,
      stageName: stage?.name ?? 'Unknown stage',
      status: deal.status,
      priority: deal.priority,
      value: formatDealValue(deal),
      expectedCloseDate: formatExpectedCloseDate(deal),
      companyName: deal.company?.name ?? 'No company on file',
      companyIndustry: deal.company?.industry ?? 'Unknown',
      contactName: deal.primaryContact
        ? `${deal.primaryContact.firstName} ${deal.primaryContact.lastName}`
        : 'No primary contact on file',
      contactTitle,
      recentActivity: formatActivitiesForPrompt(timeline.data),
    };
  }

  /**
   * Contact context for the email draft — Contact, Company, up to 5
   * recent Deals (any status, not just OPEN — a follow-up email may
   * reference a just-closed deal), and up to 5 recent timeline entries.
   */
  private async buildContactEmailContext(
    contactId: string,
    organizationId: string,
  ): Promise<Record<string, string>> {
    const contact = await this.contactsService.findOne(
      contactId,
      organizationId,
    );

    const [deals, timeline] = await Promise.all([
      this.dealsService.findAll(organizationId, {
        primaryContactId: contactId,
        page: 1,
        limit: RECENT_DEALS_LIMIT,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      }),
      this.activitiesService.getContactTimeline(contactId, organizationId, {
        page: 1,
        limit: RECENT_ACTIVITY_LIMIT,
      }),
    ]);

    return {
      contactName: `${contact.firstName} ${contact.lastName}`,
      jobTitle: contact.jobTitle ?? 'Unknown',
      companyName: contact.company?.name ?? 'No company on file',
      dealContext: formatDealsForPrompt(deals.data),
      recentActivity: formatActivitiesForPrompt(timeline.data),
    };
  }

  private async resolveContactTitle(
    contactId: string | undefined,
    organizationId: string,
  ): Promise<string> {
    if (!contactId) return 'Unknown';
    const contact = await this.contactsService.findOne(
      contactId,
      organizationId,
    );
    return contact.jobTitle ?? 'Unknown';
  }
}
