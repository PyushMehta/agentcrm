import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AiSummaryResponse } from '@agentcrm/types';
import { DealsService } from '../deals/deals.service';
import { PipelinesService } from '../pipelines/pipelines.service';
import { ActivitiesService } from '../activities/activities.service';
import { AiService } from '../ai/ai.service';
import { formatActivitiesForPrompt } from './formatting/format-activities.util';
import { notifySummaryGenerated } from './notify-summary-generated.util';

const RECENT_ACTIVITY_LIMIT = 8;

/**
 * Gathers real Deal context — the Deal itself, its Pipeline/Stage names
 * (DealResponseDto only carries `pipelineId`/`stageId`, not the names —
 * see PipelinesService.findOne's `stages` array), and its recent
 * Activity timeline — for AiService.
 */
@Injectable()
export class DealSummaryService {
  constructor(
    private readonly dealsService: DealsService,
    private readonly pipelinesService: PipelinesService,
    private readonly activitiesService: ActivitiesService,
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async summarize(
    dealId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiSummaryResponse> {
    const deal = await this.dealsService.findOne(dealId, organizationId);

    const [pipeline, timeline] = await Promise.all([
      this.pipelinesService.findOne(deal.pipelineId, organizationId),
      this.activitiesService.getDealTimeline(dealId, organizationId, {
        page: 1,
        limit: RECENT_ACTIVITY_LIMIT,
      }),
    ]);

    const stage = pipeline.stages.find((s) => s.id === deal.stageId);

    const result = await this.aiService.generateSummary(
      'deal-summary',
      {
        dealName: deal.name,
        pipelineName: pipeline.name,
        stageName: stage?.name ?? 'Unknown stage',
        status: deal.status,
        priority: deal.priority,
        value: deal.value ? `$${deal.value}` : 'not set',
        ownerName: deal.owner.name,
        recentActivity: formatActivitiesForPrompt(timeline.data),
      },
      { entityType: 'deal', entityId: dealId },
    );

    await notifySummaryGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'deal',
      dealId,
      'Deal',
      result,
    );

    return result;
  }
}
