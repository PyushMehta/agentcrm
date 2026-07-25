import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Activity, AiSummaryResponse } from '@agentcrm/types';
import { ActivitiesService } from '../activities/activities.service';
import { AiService } from '../ai/ai.service';
import { formatActivitiesForPrompt } from './formatting/format-activities.util';
import { notifySummaryGenerated } from './notify-summary-generated.util';

const SURROUNDING_TIMELINE_LIMIT = 8;

/**
 * Gathers real context for one Activity — the sprint's "Activity
 * Timeline" summary. `:id` names a single Activity (the endpoint is
 * `GET /ai/summaries/activity/:id`, matching every other summary route);
 * the "timeline" part comes from pulling the recent Activity history of
 * whichever record that Activity is linked to (its Contact, Company, or
 * Deal — see Activity.contactId/companyId/dealId, Sprint 4), so the
 * summary has surrounding context, not just one isolated entry.
 */
@Injectable()
export class ActivitySummaryService {
  constructor(
    private readonly activitiesService: ActivitiesService,
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async summarize(
    activityId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiSummaryResponse> {
    const activity = await this.activitiesService.findOne(
      activityId,
      organizationId,
    );
    const timeline = await this.loadSurroundingTimeline(
      activity,
      organizationId,
    );

    const linkedTo = describeLinkedEntity(activity);
    const mentions =
      activity.mentions.length > 0
        ? activity.mentions.map((m) => m.name).join(', ')
        : 'none';

    const result = await this.aiService.generateSummary(
      'activity-summary',
      {
        activityTitle: activity.title,
        activityType: activity.type,
        pinned: activity.pinned ? 'yes' : 'no',
        mentions,
        linkedTo,
        recentActivity: formatActivitiesForPrompt(timeline),
      },
      { entityType: 'activity', entityId: activityId },
    );

    await notifySummaryGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'activity',
      activityId,
      'Activity',
      result,
    );

    return result;
  }

  private async loadSurroundingTimeline(
    activity: Activity,
    organizationId: string,
  ): Promise<Activity[]> {
    const query = { page: 1, limit: SURROUNDING_TIMELINE_LIMIT };
    if (activity.contactId) {
      const timeline = await this.activitiesService.getContactTimeline(
        activity.contactId,
        organizationId,
        query,
      );
      return timeline.data;
    }
    if (activity.companyId) {
      const timeline = await this.activitiesService.getCompanyTimeline(
        activity.companyId,
        organizationId,
        query,
      );
      return timeline.data;
    }
    if (activity.dealId) {
      const timeline = await this.activitiesService.getDealTimeline(
        activity.dealId,
        organizationId,
        query,
      );
      return timeline.data;
    }
    return [activity];
  }
}

function describeLinkedEntity(activity: Activity): string {
  const parts: string[] = [];
  if (activity.contact)
    parts.push(
      `Contact: ${activity.contact.firstName} ${activity.contact.lastName}`,
    );
  if (activity.company) parts.push(`Company: ${activity.company.name}`);
  if (activity.deal) parts.push(`Deal: ${activity.deal.name}`);
  return parts.length > 0 ? parts.join(', ') : 'nothing (standalone activity)';
}
