import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/** Body for `PATCH /deals/:id/move` — the sole way a Deal's Stage (and,
 * derived from it, `status`/`wonAt`/`lostAt`) ever changes. See
 * prisma/schema.prisma's Deal comment. */
export class MoveDealDto {
  @IsUUID('4', { message: 'stageId must be a valid UUID.' })
  stageId!: string;

  // Only meaningful when `stageId` resolves to an `isLost` Stage —
  // ignored otherwise (see DealsService.move).
  @IsOptional()
  @IsString()
  @MaxLength(500)
  closedReason?: string;
}
