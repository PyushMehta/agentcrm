import type { PipelineBoard as PipelineBoardShape } from '@agentcrm/types';
import type { BoardStageDto } from './board-stage.dto';

export class PipelineBoardResponseDto implements PipelineBoardShape {
  pipeline!: { id: string; name: string; description: string | null };
  stages!: BoardStageDto[];
}
