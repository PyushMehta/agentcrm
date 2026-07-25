import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AiSummaryResponse } from '@agentcrm/types';
import { CompaniesService } from '../companies/companies.service';
import { DealsService } from '../deals/deals.service';
import { ActivitiesService } from '../activities/activities.service';
import { AiService } from '../ai/ai.service';
import { formatDealsForPrompt } from './formatting/format-deals.util';
import { formatActivitiesForPrompt } from './formatting/format-activities.util';
import { notifySummaryGenerated } from './notify-summary-generated.util';

const RECENT_DEALS_LIMIT = 5;
const RECENT_ACTIVITY_LIMIT = 8;
const CONTACT_COUNT_PAGE_SIZE = 1; // only `meta.total` is needed, not the rows

/**
 * Gathers real Company context (the Company itself, its contact count,
 * its Deals, its recent Activity timeline) for AiService. See
 * ContactSummaryService for the same pattern applied to Contacts.
 */
@Injectable()
export class CompanySummaryService {
  constructor(
    private readonly companiesService: CompaniesService,
    private readonly dealsService: DealsService,
    private readonly activitiesService: ActivitiesService,
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async summarize(
    companyId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiSummaryResponse> {
    const company = await this.companiesService.findOne(
      companyId,
      organizationId,
    );

    const [contacts, deals, timeline] = await Promise.all([
      this.companiesService.getContacts(
        companyId,
        organizationId,
        1,
        CONTACT_COUNT_PAGE_SIZE,
      ),
      this.dealsService.findAll(organizationId, {
        companyId,
        page: 1,
        limit: RECENT_DEALS_LIMIT,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      }),
      this.activitiesService.getCompanyTimeline(companyId, organizationId, {
        page: 1,
        limit: RECENT_ACTIVITY_LIMIT,
      }),
    ]);

    const result = await this.aiService.generateSummary(
      'company-summary',
      {
        companyName: company.name,
        industry: company.industry ?? 'Unknown',
        contactCount: String(contacts.meta.total),
        dealsSummary: formatDealsForPrompt(deals.data),
        recentActivity: formatActivitiesForPrompt(timeline.data),
      },
      { entityType: 'company', entityId: companyId },
    );

    await notifySummaryGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'company',
      companyId,
      'Company',
      result,
    );

    return result;
  }
}
