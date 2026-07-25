import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { DEAL_PRIORITIES } from '@agentcrm/types';

/** Query params for `GET /pipelines/:id/board`. No `pipelineId`/
 * `stageId`/`status` — the Pipeline is fixed by the route, and `status`
 * is implied by which Stage (column) a card sits in. */
export class QueryBoardDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ownerId must be a valid UUID.' })
  ownerId?: string;

  @IsOptional()
  @IsIn(DEAL_PRIORITIES, {
    message: `priority must be one of: ${DEAL_PRIORITIES.join(', ')}`,
  })
  priority?: (typeof DEAL_PRIORITIES)[number];

  @IsOptional()
  @IsISO8601()
  expectedCloseFrom?: string;

  @IsOptional()
  @IsISO8601()
  expectedCloseTo?: string;
}
