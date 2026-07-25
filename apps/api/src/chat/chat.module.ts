import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { RagModule } from '../rag/rag.module';
import { AiModule } from '../ai/ai.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ConversationsService } from './conversation.service';
import { ConversationsRepository } from './repositories/conversations.repository';
import { ConversationMessagesRepository } from './repositories/conversation-messages.repository';

/**
 * Sprint 11 (AI Chat Assistant). Imports `RagModule` (for
 * `RetrievalService`/`DocumentsRepository` — see `rag.module.ts`'s
 * Sprint 11 export note) and `AiModule` (for `AiService`), both
 * one-directional — neither module depends back on `ChatModule`, so no
 * `forwardRef` is needed, same shape as `WorkflowsModule`'s dependency
 * graph in Sprint 10.
 *
 * Its own `ThrottlerModule.forRoot` (distinct name from `ai-summary`'s/
 * `ai-sales`'s/`rag`'s/`workflows`'s) scopes rate limiting to
 * `ChatController` only.
 *
 * Sprint 12: exports `ChatService` and `ConversationsService` so
 * `AgentModule` can delegate a no-tool decision straight to
 * `ChatService.sendMessage` (never reimplementing the RAG-chat
 * pipeline) and reuse `ConversationsService.assertOwned` (never
 * reimplementing Conversation ownership checks). One-directional
 * (`AgentModule` imports `ChatModule`, not the reverse).
 */
@Module({
  imports: [
    ThrottlerModule.forRoot([{ name: 'chat', ttl: 60_000, limit: 20 }]),
    RagModule,
    AiModule,
  ],
  controllers: [ChatController],
  providers: [
    ChatService,
    ConversationsService,
    ConversationsRepository,
    ConversationMessagesRepository,
  ],
  exports: [
    ChatService,
    ConversationsService,
    ConversationsRepository,
    ConversationMessagesRepository,
  ],
})
export class ChatModule {}
