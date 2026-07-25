import {
  BadRequestException,
  Injectable,
  Logger,
  NotImplementedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { ConversationMessage, Prisma } from '@prisma/client';
import type {
  ChatAnswerResponse,
  ChatSource,
  RagConfidenceLevel,
} from '@agentcrm/types';
import { AiService } from '../ai/ai.service';
import { AiProviderError } from '../ai/errors/ai-provider.error';
import {
  RetrievalService,
  type RetrievedChunk,
} from '../rag/retrieval.service';
import { DocumentsRepository } from '../rag/repositories/documents.repository';
import {
  formatChunksForPrompt,
  previewChunk,
} from '../rag/formatting/format-rag-context.util';
import { ConversationsRepository } from './repositories/conversations.repository';
import { ConversationMessagesRepository } from './repositories/conversation-messages.repository';
import { ConversationsService } from './conversation.service';
import { SendMessageDto } from './dto/send-message.dto';
import { generateConversationTitle } from './formatting/generate-conversation-title.util';
import { formatConversationHistory } from './formatting/format-conversation-history.util';

// "Maximum history: 10 messages, oldest dropped first" — sprint brief.
const MAX_HISTORY = 10;
const NO_CONTEXT_ANSWER =
  "I don't have any relevant information in the knowledge base to answer that.";

/**
 * The chat flow's business-layer orchestrator — the only class that
 * touches `RetrievalService`, `AiService`, and the Conversation
 * repositories together, so "how does a question become a grounded,
 * persisted reply" lives in exactly one place. `ChatController` calls
 * this and `ConversationsService`, nothing else (thin controller); this
 * never reaches a Provider or the ModelRouter directly (same invariant
 * every AI-touching business service in this codebase holds since
 * Sprint 7).
 *
 * This is NOT an agent: there is no planning loop, no tool calling, no
 * decision-making about what to do next — one retrieval call, one
 * generation call, one persisted reply, every time. See README.md "AI
 * Chat Assistant §Scope boundary."
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly conversationsRepository: ConversationsRepository,
    private readonly messagesRepository: ConversationMessagesRepository,
    private readonly conversationsService: ConversationsService,
    private readonly retrievalService: RetrievalService,
    private readonly documentsRepository: DocumentsRepository,
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * `conversationId` omitted → create a Conversation (title derived from
   * this message), save it as the first turn. `conversationId` present →
   * load the existing Conversation (org+user-owned, 404 otherwise),
   * append this turn. Either way: save the user's message immediately
   * (before retrieval/generation even start) — the user really did say
   * that, and it should survive even if generation then fails, so a
   * failed reply is retryable via `regenerate` without re-sending the
   * question. See README.md "AI Chat Assistant §Why the user message is
   * always saved."
   */
  async sendMessage(
    organizationId: string,
    userId: string,
    dto: SendMessageDto,
  ): Promise<ChatAnswerResponse> {
    const isNewConversation = !dto.conversationId;
    const conversation = dto.conversationId
      ? await this.conversationsService.assertOwned(
          dto.conversationId,
          organizationId,
          userId,
        )
      : await this.conversationsRepository.create({
          organizationId,
          userId,
          title: generateConversationTitle(dto.message),
        });

    if (isNewConversation) {
      await this.notifyConversationStarted(
        organizationId,
        userId,
        conversation.id,
        conversation.title,
      );
    }

    await this.messagesRepository.create({
      conversationId: conversation.id,
      role: 'USER',
      content: dto.message,
    });
    await this.conversationsRepository.touch(conversation.id);

    // The just-saved user message is always the last of these — dropped
    // from `history` below since it's restated as the prompt's separate
    // `{{query}}` variable, not duplicated inside `{{history}}` too.
    const recent = await this.messagesRepository.findRecent(
      conversation.id,
      MAX_HISTORY,
    );
    const historyForPrompt = recent.slice(0, -1);

    return this.generateAndPersist(
      conversation.id,
      organizationId,
      dto.message,
      historyForPrompt,
    );
  }

  /** Sprint 14 — fired once, right when a Conversation is created (never
   * on a reply within an existing one). Never allowed to throw back into
   * the caller — same "notification failures must never break a real
   * feature" rule every other `emitWorkflowEvent`-shaped method in this
   * codebase follows. */
  private async notifyConversationStarted(
    organizationId: string,
    userId: string,
    conversationId: string,
    title: string,
  ): Promise<void> {
    try {
      await this.eventEmitter.emitAsync('CHAT_CONVERSATION_STARTED', {
        organizationId,
        userId,
        event: 'CHAT_CONVERSATION_STARTED',
        entityType: 'conversation',
        entityId: conversationId,
        context: { title },
      });
    } catch {
      // Swallowed deliberately — see this method's doc comment.
    }
  }

  /**
   * Regenerates the last ASSISTANT message — never a USER message (per
   * the sprint's explicit rule). If the last message is already a
   * dangling USER message (e.g. the previous `sendMessage` call
   * returned `status: 'unavailable'` and nothing was ever generated for
   * it), there's nothing to delete — this just generates the missing
   * reply, which is also exactly the "Retry" button's use case on the
   * frontend.
   */
  async regenerate(
    conversationId: string,
    organizationId: string,
    userId: string,
  ): Promise<ChatAnswerResponse> {
    await this.conversationsService.assertOwned(
      conversationId,
      organizationId,
      userId,
    );

    const last = await this.messagesRepository.findLast(conversationId);
    if (!last) {
      throw new BadRequestException('This conversation has no messages yet.');
    }
    if (last.role === 'ASSISTANT') {
      await this.messagesRepository.deleteById(last.id);
    }

    const recent = await this.messagesRepository.findRecent(
      conversationId,
      MAX_HISTORY,
    );
    const target = recent[recent.length - 1];
    if (!target || target.role !== 'USER') {
      throw new BadRequestException(
        'Nothing to regenerate — this conversation has no pending user question.',
      );
    }
    const historyForPrompt = recent.slice(0, -1);

    return this.generateAndPersist(
      conversationId,
      organizationId,
      target.content,
      historyForPrompt,
    );
  }

  /**
   * The shared retrieval → prompt → generation → persist pipeline used
   * by both `sendMessage` and `regenerate` — one place, not two copies.
   * Mirrors `RagAnswerService.answer`'s shape closely (same zero-context
   * short-circuit, same try/catch → `{status:'unavailable'}` contract),
   * with `history` added to the prompt variables.
   */
  private async generateAndPersist(
    conversationId: string,
    organizationId: string,
    query: string,
    historyMessages: ConversationMessage[],
  ): Promise<ChatAnswerResponse> {
    try {
      const retrieved = await this.retrievalService.search(
        query,
        organizationId,
      );

      if (retrieved.length === 0) {
        // Same deterministic short-circuit as Sprint 9's RagAnswerService
        // — no relevant chunks means no grounded answer is possible, so
        // skip the model call rather than asking it to reason over
        // nothing and hope it says so.
        return this.persistAssistantMessage(
          conversationId,
          NO_CONTEXT_ANSWER,
          [],
          'low',
          'none',
        );
      }

      const context = formatChunksForPrompt(retrieved);
      const history = formatConversationHistory(historyMessages);

      const generation = await this.aiService.generateChatAnswer(
        'chat-answer',
        { history, context, query },
        { entityType: 'chat', entityId: conversationId },
      );

      if (generation.status === 'unavailable') {
        return {
          status: 'unavailable',
          conversationId,
          message: generation.message,
        };
      }

      const sources = await this.buildSources(retrieved, organizationId);

      return this.persistAssistantMessage(
        conversationId,
        generation.answer,
        sources,
        generation.confidence,
        generation.model,
      );
    } catch (err) {
      if (
        err instanceof AiProviderError ||
        err instanceof NotImplementedException
      ) {
        const reason =
          err instanceof AiProviderError ? err.reason : 'not_implemented';
        this.logger.warn(
          `chat answer unavailable conversation=${conversationId} reason=${reason}`,
        );
        return {
          status: 'unavailable',
          conversationId,
          message: 'AI assistant unavailable.',
        };
      }
      throw err;
    }
  }

  /** Real document titles for the retrieved chunks — the model never
   * produces these itself (see `ChatSource`'s doc comment in
   * packages/types/src/chat.ts). Identical to
   * `RagAnswerService.buildSources`, kept as its own copy rather than a
   * shared helper since the two live in different modules and this is
   * ~10 lines, not logic worth a cross-module dependency for. */
  private async buildSources(
    retrieved: RetrievedChunk[],
    organizationId: string,
  ): Promise<ChatSource[]> {
    const documentIds = Array.from(new Set(retrieved.map((r) => r.documentId)));
    const documents = await this.documentsRepository.findManyReadyByIds(
      organizationId,
      documentIds,
    );
    const titleById = new Map(documents.map((d) => [d.id, d.title]));

    return retrieved.map((r) => ({
      documentId: r.documentId,
      title: titleById.get(r.documentId) ?? 'Untitled document',
      score: Math.round(r.score * 1000) / 1000,
      preview: previewChunk(r.content),
    }));
  }

  private async persistAssistantMessage(
    conversationId: string,
    answer: string,
    sources: ChatSource[],
    confidence: RagConfidenceLevel,
    model: string,
  ): Promise<ChatAnswerResponse> {
    // ChatSource[]/RagConfidenceLevel are plain, JSON-safe interfaces —
    // same TS index-signature limitation as AiRagSource in
    // RagAnswerService.persist, not an actual type mismatch.
    const metadata = {
      sources,
      confidence,
    } as unknown as Prisma.InputJsonValue;
    const message = await this.messagesRepository.create({
      conversationId,
      role: 'ASSISTANT',
      content: answer,
      metadata,
    });
    await this.conversationsRepository.touch(conversationId);

    return {
      status: 'ok',
      conversationId,
      messageId: message.id,
      answer,
      sources,
      confidence,
      generatedAt: message.createdAt.toISOString(),
      model,
    };
  }
}
