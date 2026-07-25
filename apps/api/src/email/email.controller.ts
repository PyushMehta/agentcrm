import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import type { SyncEmailAccountResult } from '@agentcrm/types';
import { EmailService } from './email.service';
import { ConnectEmailAccountDto } from './dto/connect-account.dto';
import { SendEmailDto } from './dto/send-email.dto';
import { QueryEmailMessagesDto } from './dto/query-messages.dto';
import { EmailAccountResponseDto } from './dto/email-account-response.dto';
import { EmailMessageResponseDto } from './dto/email-message-response.dto';
import { PaginatedEmailMessagesResponseDto } from './dto/paginated-email-messages-response.dto';

/**
 * No route accepts an organizationId (or, for account routes, a userId)
 * from the client — every method takes it from `@CurrentUser()`, same
 * enforcement posture as every other Controller in this codebase (see
 * ContactsController's class comment). No route-level
 * `@RequirePermissions()`: any authenticated member may manage their own
 * connected mailboxes, matching this sprint's scope (no fine-grained
 * Email permission was requested).
 */
@Controller('email')
export class EmailController {
  constructor(private readonly emailService: EmailService) {}

  @Post('accounts')
  @HttpCode(HttpStatus.CREATED)
  connectAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConnectEmailAccountDto,
  ): Promise<EmailAccountResponseDto> {
    return this.emailService.connectAccount(
      user.organizationId,
      user.userId,
      dto,
    );
  }

  @Get('accounts')
  listAccounts(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EmailAccountResponseDto[]> {
    return this.emailService.listAccounts(user.organizationId, user.userId);
  }

  @Delete('accounts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  disconnectAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.emailService.disconnectAccount(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Post('accounts/:id/sync')
  syncAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SyncEmailAccountResult> {
    return this.emailService.syncAccount(id, user.organizationId, user.userId);
  }

  @Post('accounts/:id/send')
  @HttpCode(HttpStatus.CREATED)
  sendEmail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendEmailDto,
  ): Promise<EmailMessageResponseDto> {
    return this.emailService.sendEmail(
      id,
      user.organizationId,
      user.userId,
      dto,
    );
  }

  @Get('messages')
  findMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryEmailMessagesDto,
  ): Promise<PaginatedEmailMessagesResponseDto> {
    return this.emailService.findMessages(user.organizationId, query);
  }

  @Get('messages/:id')
  findMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EmailMessageResponseDto> {
    return this.emailService.findMessage(id, user.organizationId);
  }

  @Get('messages/:id/thread')
  findThread(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EmailMessageResponseDto[]> {
    return this.emailService.findThread(id, user.organizationId);
  }

  /** Backs the Contact page's Email History widget. `limit` defaults to a
   * small recent window — the widget is a preview, not the full search
   * surface GET /email/messages already provides. */
  @Get('contacts/:contactId/history')
  findRecentByContact(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contactId', ParseUUIDPipe) contactId: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ): Promise<EmailMessageResponseDto[]> {
    return this.emailService.findRecentByContact(
      user.organizationId,
      contactId,
      limit ?? 10,
    );
  }

  /** Backs the Company page's Email History widget — see
   * findRecentByContact above. */
  @Get('companies/:companyId/history')
  findRecentByCompany(
    @CurrentUser() user: AuthenticatedUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ): Promise<EmailMessageResponseDto[]> {
    return this.emailService.findRecentByCompany(
      user.organizationId,
      companyId,
      limit ?? 10,
    );
  }
}
