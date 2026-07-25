import type { PipelineBoard, PipelineBoardStage } from '@agentcrm/types';
import { formatDealsForPrompt } from './format-deals.util';

export interface PipelineBoardRollup {
  stageBreakdown: string;
  wonSummary: string;
  lostSummary: string;
  openSummary: string;
}

/**
 * `PipelinesService.getBoard` already groups every active Deal by Stage
 * (see README.md "The Kanban board") — this just re-derives the
 * won/lost/open rollup PipelineSummaryService's prompt needs from that
 * same data, rather than issuing separate queries per bucket. A Stage's
 * own `isWon`/`isLost` flags are the single source of truth for which
 * bucket it belongs to, exactly as they are for `DealsService.deriveStatusFields`.
 */
export function formatPipelineBoardForPrompt(
  board: PipelineBoard,
): PipelineBoardRollup {
  const stageBreakdown = board.stages
    .map(
      (stage) =>
        `- ${stage.name}: ${stage.dealCount} deal(s), $${stage.totalValue}`,
    )
    .join('\n');

  const wonStages = board.stages.filter((stage) => stage.isWon);
  const lostStages = board.stages.filter((stage) => stage.isLost);
  const openStages = board.stages.filter(
    (stage) => !stage.isWon && !stage.isLost,
  );

  return {
    stageBreakdown: stageBreakdown || '(no stages)',
    wonSummary: summarizeBucket(wonStages),
    lostSummary: summarizeBucket(lostStages),
    openSummary: summarizeBucket(openStages),
  };
}

function summarizeBucket(stages: PipelineBoardStage[]): string {
  const deals = stages.flatMap((stage) => stage.deals);
  if (deals.length === 0) return '(none)';
  const totalValue = stages.reduce(
    (sum, stage) => sum + BigInt(stage.totalValue || '0'),
    BigInt(0),
  );
  return `${deals.length} deal(s), $${totalValue.toString()} total\n${formatDealsForPrompt(deals)}`;
}
