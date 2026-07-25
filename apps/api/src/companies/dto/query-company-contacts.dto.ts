import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** Query params for GET /companies/:id/contacts — pagination only. The
 * heavier search/filter/sort surface belongs to GET /contacts itself
 * (Sprint 2); this endpoint answers one narrower question — "which
 * contacts work at this company" — not a general contacts search scoped
 * by company. */
export class QueryCompanyContactsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: 'limit cannot exceed 100.' })
  limit: number = 20;
}
