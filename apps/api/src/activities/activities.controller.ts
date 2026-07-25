import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { ActivitiesService } from './activities.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { QueryActivitiesDto } from './dto/query-activities.dto';
import { ActivityResponseDto } from './dto/activity-response.dto';
import { PaginatedActivitiesResponseDto } from './dto/paginated-activities-response.dto';

/**
 * Same enforcement posture as Sprint 2/3's ContactsController/
 * CompaniesController: no route accepts an organizationId from the
 * client — every method takes it from `@CurrentUser()`, resolved from the
 * verified, live-checked access token (see docs/AUTHENTICATION.md §8).
 * The global JwtAuthGuard from AuthModule protects every route here; no
 * route-level @Roles()/@RequirePermissions() is applied, matching this
 * sprint's scope (no fine-grained Activity permission was requested).
 *
 * GET /contacts/:id/timeline and GET /companies/:id/timeline are NOT
 * here — see TimelineController in this same module for why they're a
 * separate controller rather than methods on this one.
 */
@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateActivityDto,
  ): Promise<ActivityResponseDto> {
    return this.activitiesService.create(user.organizationId, user.userId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryActivitiesDto,
  ): Promise<PaginatedActivitiesResponseDto> {
    return this.activitiesService.findAll(user.organizationId, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ActivityResponseDto> {
    return this.activitiesService.findOne(id, user.organizationId);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateActivityDto,
  ): Promise<ActivityResponseDto> {
    return this.activitiesService.update(id, user.organizationId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.activitiesService.remove(id, user.organizationId);
  }

  @Post(':id/pin')
  pin(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ActivityResponseDto> {
    return this.activitiesService.pin(id, user.organizationId);
  }

  @Post(':id/unpin')
  unpin(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ActivityResponseDto> {
    return this.activitiesService.unpin(id, user.organizationId);
  }
}
