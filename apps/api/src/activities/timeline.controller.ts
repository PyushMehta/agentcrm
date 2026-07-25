import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { ActivitiesService } from './activities.service';
import { QueryTimelineDto } from './dto/query-timeline.dto';
import { PaginatedActivitiesResponseDto } from './dto/paginated-activities-response.dto';

/**
 * A deliberately separate, prefix-less controller for GET
 * /contacts/:id/timeline, GET /companies/:id/timeline, and (Sprint 5)
 * GET /deals/:id/timeline.
 *
 * Why not add these as methods on ContactsController/CompaniesController/
 * DealsController (the way Sprint 3 added `GET /companies/:id/contacts`
 * directly to CompaniesController)? Doing that would require each of
 * those modules to import ActivitiesModule to inject ActivitiesService —
 * creating a NEW circular dependency on top of the existing
 * Contacts↔Companies and Deals↔Pipelines forwardRef pairs, and touching
 * three files from prior sprints for a feature that belongs entirely to
 * this one. A standalone controller with no class-level route prefix —
 * routes declared with their full literal path — sidesteps both
 * problems: ActivitiesModule depends on ContactsModule/CompaniesModule/
 * DealsModule (one-directional, no forwardRef needed — see
 * ActivitiesService), and Sprint 2/3/5's Contacts/Companies/Deals
 * controllers are untouched, per this sprint's "maintain the existing
 * architecture, do NOT refactor unrelated code" instruction.
 */
@Controller()
export class TimelineController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get('contacts/:id/timeline')
  getContactTimeline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryTimelineDto,
  ): Promise<PaginatedActivitiesResponseDto> {
    return this.activitiesService.getContactTimeline(
      id,
      user.organizationId,
      query,
    );
  }

  @Get('companies/:id/timeline')
  getCompanyTimeline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryTimelineDto,
  ): Promise<PaginatedActivitiesResponseDto> {
    return this.activitiesService.getCompanyTimeline(
      id,
      user.organizationId,
      query,
    );
  }

  @Get('deals/:id/timeline')
  getDealTimeline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryTimelineDto,
  ): Promise<PaginatedActivitiesResponseDto> {
    return this.activitiesService.getDealTimeline(
      id,
      user.organizationId,
      query,
    );
  }
}
