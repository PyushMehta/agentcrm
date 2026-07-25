import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateDealDto } from './create-deal.dto';

// `pipelineId`/`stageId` excluded — a Deal's Pipeline is immutable after
// creation, and Stage moves exclusively go through
// `PATCH /deals/:id/move` (MoveDealDto) so status derivation always
// happens on the one code path that changes board position. See
// prisma/schema.prisma's Deal comment.
export class UpdateDealDto extends PartialType(
  OmitType(CreateDealDto, ['pipelineId', 'stageId'] as const),
) {}
