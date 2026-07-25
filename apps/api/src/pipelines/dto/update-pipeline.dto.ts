import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreatePipelineDto } from './create-pipeline.dto';

export class UpdatePipelineDto extends PartialType(CreatePipelineDto) {
  // Sets/clears `archivedAt` — see prisma/schema.prisma's Pipeline
  // comment on why archiving is a distinct lifecycle from soft-delete.
  // Not part of CreatePipelineDto: a new Pipeline is never created
  // pre-archived.
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}
