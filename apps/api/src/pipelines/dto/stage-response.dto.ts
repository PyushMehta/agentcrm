import type { PipelineStage as StageShape } from '@agentcrm/types';
import type { PipelineStage } from '@prisma/client';

export class StageResponseDto implements StageShape {
  id!: string;
  pipelineId!: string;
  name!: string;
  order!: number;
  isWon!: boolean;
  isLost!: boolean;
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(stage: PipelineStage): StageResponseDto {
    const dto = new StageResponseDto();
    dto.id = stage.id;
    dto.pipelineId = stage.pipelineId;
    dto.name = stage.name;
    dto.order = stage.order;
    dto.isWon = stage.isWon;
    dto.isLost = stage.isLost;
    dto.createdAt = stage.createdAt.toISOString();
    dto.updatedAt = stage.updatedAt.toISOString();
    return dto;
  }
}
