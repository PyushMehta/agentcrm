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
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { ChatAnswerResponse } from '@agentcrm/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { ChatService } from './chat.service';
import { ConversationsService } from './conversation.service';
import { SendMessageDto } from './dto/send-message.dto';
import { RenameConversationDto } from './dto/rename-conversation.dto';
import { QueryConversationsDto } from './dto/query-conversations.dto';
import { ConversationResponseDto } from './dto/conversation-response.dto';
import { PaginatedConversationsResponseDto } from './dto/paginated-conversations-response.dto';

/**
 * Thin — every route is one or two lines into `ChatService`/
 * `ConversationsService`. Same enforcement posture as every prior
 * sprint's Controller: no route accepts an `organizationId` from the
 * client, and here neither does a `userId` — both are always resolved
 * from `@CurrentUser()`, since a Conversation is private to the
 * requesting User (see the Prisma schema's Conversation comment).
 *
 * `ThrottlerGuard` (via this module's own `ThrottlerModule.forRoot`)
 * guards the whole controller — `POST /chat` and
 * `POST /conversations/:id/regenerate` are the two routes that actually
 * trigger AI calls, same "protect the local model from being hammered"
 * posture as every other AI-triggering controller in this app.
 */
@UseGuards(ThrottlerGuard)
@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly conversationsService: ConversationsService,
  ) {}

  @Post()
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SendMessageDto,
  ): Promise<ChatAnswerResponse> {
    return this.chatService.sendMessage(user.organizationId, user.userId, dto);
  }

  @Get('conversations')
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryConversationsDto,
  ): Promise<PaginatedConversationsResponseDto> {
    return this.conversationsService.findAll(
      user.organizationId,
      user.userId,
      query,
    );
  }

  @Get('conversations/:id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ConversationResponseDto> {
    return this.conversationsService.findOne(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Delete('conversations/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.conversationsService.remove(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Patch('conversations/:id/title')
  rename(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenameConversationDto,
  ): Promise<ConversationResponseDto> {
    return this.conversationsService.rename(
      id,
      user.organizationId,
      user.userId,
      dto,
    );
  }

  @Post('conversations/:id/regenerate')
  regenerate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ChatAnswerResponse> {
    return this.chatService.regenerate(id, user.organizationId, user.userId);
  }
}
