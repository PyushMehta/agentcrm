import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AiSummaryResponse } from '@agentcrm/types';
import { ContactsService } from '../contacts/contacts.service';
import { DealsService } from '../deals/deals.service';
import { ActivitiesService } from '../activities/activities.service';
import { AiService } from '../ai/ai.service';
import { formatDealsForPrompt } from './formatting/format-deals.util';
import { formatActivitiesForPrompt } from './formatting/format-activities.util';
import { notifySummaryGenerated } from './notify-summary-generated.util';

const RECENT_DEALS_LIMIT = 5;
const RECENT_ACTIVITY_LIMIT = 8;

/**
 * Gathers real Contact context (the Contact itself, its open Deals, its
 * recent Activity timeline) and hands it to AiService — this class does
 * no generation itself, just assembly, per the sprint's "keep them
 * small, AiService performs generation" split.
 */
@Injectable()
export class ContactSummaryService {
  constructor(
    private readonly contactsService: ContactsService,
    private readonly dealsService: DealsService,
    private readonly activitiesService: ActivitiesService,
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async summarize(
    contactId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiSummaryResponse> {
    const contact = await this.contactsService.findOne(
      contactId,
      organizationId,
    );

    const [openDeals, timeline] = await Promise.all([
      this.dealsService.findAll(organizationId, {
        primaryContactId: contactId,
        status: 'OPEN',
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

    const result = await this.aiService.generateSummary(
      'contact-summary',
      {
        contactName: `${contact.firstName} ${contact.lastName}`,
        jobTitle: contact.jobTitle ?? 'Unknown',
        companyName: contact.company?.name ?? 'No company on file',
        status: contact.status,
        dealsSummary: formatDealsForPrompt(openDeals.data),
        recentActivity: formatActivitiesForPrompt(timeline.data),
      },
      { entityType: 'contact', entityId: contactId },
    );

    await notifySummaryGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'contact',
      contactId,
      'Contact',
      result,
    );

    return result;
  }
}
