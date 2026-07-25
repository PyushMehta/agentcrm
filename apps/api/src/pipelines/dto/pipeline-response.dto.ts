import type { Pipeline as PipelineShape } from '@agentcrm/types';
import type { PipelineWithRelations } from '../pipelines.repository';
import { StageResponseDto } from './stage-response.dto';

/**
 * Shapes a Pipeline for the wire, matching the `Pipeline` interface
 * shared with the frontend via @agentcrm/types — same pattern as
 * Sprint 2/3's ContactResponseDto/CompanyResponseDto. Always includes
 * `stages` (unlike Company's contacts, which are paginated separately) —
 * a Pipeline realistically has a handful of Stages, so returning them
 * inline everywhere is cheap and is what the Pipeline Manager and Kanban
 * board both need immediately.
 */
export class PipelineResponseDto implements PipelineShape {
  id!: string;
  name!: string;
  description!: string | null;
  archived!: boolean;
  stages!: StageResponseDto[];
  createdBy!: { id: string; name: string };
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(pipeline: PipelineWithRelations): PipelineResponseDto {
    const dto = new PipelineResponseDto();
    dto.id = pipeline.id;
    dto.name = pipeline.name;
    dto.description = pipeline.description;
    dto.archived = pipeline.archivedAt !== null;
    dto.stages = pipeline.stages
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((stage) => StageResponseDto.fromEntity(stage));
    dto.createdBy = {
      id: pipeline.createdBy.id,
      name: pipeline.createdBy.name,
    };
    dto.createdAt = pipeline.createdAt.toISOString();
    dto.updatedAt = pipeline.updatedAt.toISOString();
    return dto;
  }
}
