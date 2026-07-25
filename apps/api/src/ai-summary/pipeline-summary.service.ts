import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AiSummaryResponse } from '@agentcrm/types';
import { PipelinesService } from '../pipelines/pipelines.service';
import { QueryBoardDto } from '../deals/dto/query-board.dto';
import { AiService } from '../ai/ai.service';
import { formatPipelineBoardForPrompt } from './formatting/format-pipeline-board.util';
import { notifySummaryGenerated } from './notify-summary-generated.util';

/**
 * Gathers real Pipeline context — reuses the exact same Kanban board
 * assembly (`PipelinesService.getBoard`) the frontend board renders
 * from, so "what deals are in this pipeline, grouped by stage, with
 * won/lost/open rollups" is computed once, not duplicated for AI's sake.
 */
@Injectable()
export class PipelineSummaryService {
  constructor(
    private readonly pipelinesService: PipelinesService,
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async summarize(
    pipelineId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiSummaryResponse> {
    const board = await this.pipelinesService.getBoard(
      pipelineId,
      organizationId,
      new QueryBoardDto(),
    );
    const rollup = formatPipelineBoardForPrompt(board);

    const result = await this.aiService.generateSummary(
      'pipeline-summary',
      {
        pipelineName: board.pipeline.name,
        stageBreakdown: rollup.stageBreakdown,
        wonSummary: rollup.wonSummary,
        lostSummary: rollup.lostSummary,
        openSummary: rollup.openSummary,
      },
      { entityType: 'pipeline', entityId: pipelineId },
    );

    await notifySummaryGenerated(
      this.eventEmitter,
      organizationId,
      userId,
      'pipeline',
      pipelineId,
      'Pipeline',
      result,
    );

    return result;
  }
}
