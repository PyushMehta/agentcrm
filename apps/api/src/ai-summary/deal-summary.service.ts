import { Injectable } from '@nestjs/common';
import type { AiSummaryResponse } from '@agentcrm/types';
import { DealsService } from '../deals/deals.service';
import { PipelinesService } from '../pipelines/pipelines.service';
import { ActivitiesService } from '../activities/activities.service';
import { AiService } from '../ai/ai.service';
import { formatActivitiesForPrompt } from './formatting/format-activities.util';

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
  ) {}

  async summarize(
    dealId: string,
    organizationId: string,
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

    return this.aiService.generateSummary(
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
  }
}
