import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import type { MarkAllReadResult } from '@agentcrm/types';
import { NotificationsService } from './notifications.service';
import { QueryNotificationsDto } from './dto/query-notifications.dto';
import { NotificationResponseDto } from './dto/notification-response.dto';
import { PaginatedNotificationsResponseDto } from './dto/paginated-notifications-response.dto';

/**
 * No route accepts an organizationId/userId from the client — every
 * method takes both from `@CurrentUser()`, same enforcement posture as
 * every other Controller in this codebase (see ContactsController's
 * class comment). No route-level `@RequirePermissions()`: a
 * Notification is exactly as user-private as an EmailAccount/
 * Conversation, so any authenticated member manages only their own —
 * there is no "notifications belonging to someone else" surface to
 * permission-gate in the first place.
 */
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryNotificationsDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    return this.notificationsService.findAll(
      user.organizationId,
      user.userId,
      query,
    );
  }

  @Get('unread')
  findUnread(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryNotificationsDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    return this.notificationsService.findUnread(
      user.organizationId,
      user.userId,
      query,
    );
  }

  @Patch('read-all')
  markAllRead(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MarkAllReadResult> {
    return this.notificationsService.markAllRead(
      user.organizationId,
      user.userId,
    );
  }

  @Patch(':id/read')
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NotificationResponseDto> {
    return this.notificationsService.markRead(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.notificationsService.remove(
      id,
      user.organizationId,
      user.userId,
    );
  }
}
