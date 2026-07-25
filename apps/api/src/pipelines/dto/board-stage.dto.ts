import type { PipelineBoardStage as BoardStageShape } from '@agentcrm/types';
import type { DealBoardCardDto } from '../../deals/dto/deal-board-card.dto';

/** One column of the Kanban board — a Stage plus its Deals and the
 * sprint's explicit "deal counts"/"total value per stage" aggregates.
 * Assembled by PipelinesService.getBoard from a Stage entity and the
 * subset of DealBoardCardDto[] belonging to it — see that method. */
export class BoardStageDto implements BoardStageShape {
  id!: string;
  name!: string;
  order!: number;
  isWon!: boolean;
  isLost!: boolean;
  dealCount!: number;
  totalValue!: string;
  deals!: DealBoardCardDto[];
}
