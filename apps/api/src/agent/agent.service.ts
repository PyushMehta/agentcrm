import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from '@prisma/client';
import type {
  AgentResponse,
  AgentToolDefinition,
  ChatAnswerResponse,
  ToolExecutionResult,
} from '@agentcrm/types';
import { AiService } from '../ai/ai.service';
import { ToolRegistryService } from '../ai/tools/tool-registry.service';
import type { ToolDefinition } from '../ai/interfaces/tool-definition.interface';
import { ChatService } from '../chat/chat.service';
import { ConversationsService } from '../chat/conversation.service';
import { ConversationsRepository } from '../chat/repositories/conversations.repository';
import { ConversationMessagesRepository } from '../chat/repositories/conversation-messages.repository';
import { generateConversationTitle } from '../chat/formatting/generate-conversation-title.util';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { ToolDispatcherService } from './tool-dispatcher.service';
import { ToolValidationService } from './tool-validation.service';
import { ToolExecutorService } from './tool-executor.service';
import { AgentDecideDto } from './dto/agent-decide.dto';
import { AgentConfirmDto } from './dto/agent-confirm.dto';
import type { ValidatedToolArguments } from './interfaces/validated-tool-call.interface';

/**
 * The whole tool-calling flow's orchestrator — the only class that
 * touches `ToolDispatcherService`, `ToolValidationService`,
 * `ToolExecutorService`, and `ChatService` together. Mirrors
 * `ChatService`'s own shape from Sprint 11 (one class owning "how does a
 * message become a persisted, grounded reply"), extended here to cover
 * "...or how does a message become a validated tool call." Never
 * bypasses `AiService`, never touches a business Service directly
 * (`ToolExecutorService` owns that boundary) — same invariants every
 * AI-touching business service in this codebase holds.
 */
@Injectable()
export class AgentService {
  constructor(
    private readonly toolDispatcher: ToolDispatcherService,
    private readonly toolValidation: ToolValidationService,
    private readonly toolExecutor: ToolExecutorService,
    private readonly toolRegistry: ToolRegistryService,
    private readonly aiService: AiService,
    private readonly chatService: ChatService,
    private readonly conversationsService: ConversationsService,
    private readonly conversationsRepository: ConversationsRepository,
    private readonly messagesRepository: ConversationMessagesRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * `POST /agent/decide`. Three possible outcomes:
   * 1. No tool applies (or the model named one that isn't real) → falls
   *    straight through to `ChatService.sendMessage` — the exact same
   *    RAG-grounded chat pipeline Sprint 11 built, never reimplemented.
   * 2. A READ tool applies → executes immediately (no confirmation) and
   *    returns a finished answer.
   * 3. A WRITE tool applies → validates everything but does NOT
   *    execute; returns `requiresConfirmation: true` for the frontend to
   *    show a confirmation card. Nothing is persisted as an ASSISTANT
   *    reply yet, since nothing has happened yet.
   */
  async decide(
    organizationId: string,
    user: AuthenticatedUser,
    dto: AgentDecideDto,
  ): Promise<AgentResponse> {
    const dispatch = await this.toolDispatcher.decide(
      dto.message,
      dto.conversationId ?? organizationId,
    );

    if (dispatch.status === 'unavailable') {
      // Can't even decide whether a tool applies — still worth trying a
      // plain chat answer; that pipeline has its own independent
      // unavailable handling, so this isn't compounding one failure
      // into a guaranteed second one.
      return this.delegateToChat(
        organizationId,
        user.userId,
        dto.conversationId,
        dto.message,
      );
    }

    const tool = this.resolveTool(dispatch.tool);
    if (!tool) {
      // "Invalid tool → AI replies normally" — including "no tool at all."
      return this.delegateToChat(
        organizationId,
        user.userId,
        dto.conversationId,
        dto.message,
      );
    }

    // A real tool was requested — from here on THIS service owns
    // Conversation/message persistence (ChatService.sendMessage is
    // never called in this branch, so its own save-the-user-message
    // logic never runs, avoiding a double save).
    const conversation = dto.conversationId
      ? await this.conversationsService.assertOwned(
          dto.conversationId,
          organizationId,
          user.userId,
        )
      : await this.conversationsRepository.create({
          organizationId,
          userId: user.userId,
          title: generateConversationTitle(dto.message),
        });
    await this.messagesRepository.create({
      conversationId: conversation.id,
      role: 'USER',
      content: dto.message,
    });
    await this.conversationsRepository.touch(conversation.id);

    // Never trust model arguments — validated against the tool's real
    // schema and the caller's real permissions before anything else.
    const validated = this.toolValidation.validate(
      tool,
      dispatch.arguments,
      user,
    );

    if (tool.category === 'write') {
      return {
        status: 'ok',
        conversationId: conversation.id,
        decision: {
          tool: tool.name,
          arguments: validated,
          confidence: dispatch.confidence,
        },
        requiresConfirmation: true,
      };
    }

    return this.runToolAndRespond(
      conversation.id,
      organizationId,
      user.userId,
      dto.message,
      tool,
      validated,
    );
  }

  /**
   * `POST /agent/confirm` — executes a WRITE tool only after explicit
   * user confirmation. Re-validates permission and argument shape from
   * scratch (never trusts the client's echoed `tool`/`arguments` at
   * face value, even though the frontend only ever echoes back exactly
   * what `decide` showed it) — see `AgentConfirmDto`'s doc comment.
   */
  async confirm(
    organizationId: string,
    user: AuthenticatedUser,
    dto: AgentConfirmDto,
  ): Promise<AgentResponse> {
    const conversation = await this.conversationsService.assertOwned(
      dto.conversationId,
      organizationId,
      user.userId,
    );
    const tool = this.toolRegistry.get(dto.tool); // unregistered tool name here is a genuine client error (404)
    const validated = this.toolValidation.validate(
      tool,
      dto.arguments ?? {},
      user,
    );

    // No free-text message on a confirm request — the conversation's
    // last USER message (the one that produced this confirmation) is
    // the honest stand-in for "what the user actually asked for" when
    // generating the final natural-language response.
    const last = await this.messagesRepository.findLast(conversation.id);
    const query =
      last && last.role === 'USER' ? last.content : `Confirm: ${tool.name}`;

    return this.runToolAndRespond(
      conversation.id,
      organizationId,
      user.userId,
      query,
      tool,
      validated,
    );
  }

  /** `GET /agent/tools` — the same Tool Registry a future Developer Mode
   * Tool Registry UI would read, per Sprint 6's own design intent. */
  listTools(): AgentToolDefinition[] {
    return this.toolRegistry.list().map((tool) => ({
      name: tool.name,
      description: tool.description,
      category: tool.category,
      parameters: tool.parameters,
      requiredPermission: tool.requiredPermission,
    }));
  }

  private resolveTool(name: string | null): ToolDefinition | null {
    if (!name) return null;
    try {
      return this.toolRegistry.get(name);
    } catch {
      return null;
    }
  }

  private async delegateToChat(
    organizationId: string,
    userId: string,
    conversationId: string | undefined,
    message: string,
  ): Promise<AgentResponse> {
    const chatResult = await this.chatService.sendMessage(
      organizationId,
      userId,
      {
        conversationId,
        message,
      },
    );
    return this.fromChatAnswer(chatResult);
  }

  private fromChatAnswer(chatResult: ChatAnswerResponse): AgentResponse {
    if (chatResult.status === 'unavailable') {
      return {
        status: 'unavailable',
        conversationId: chatResult.conversationId,
        message: chatResult.message,
      };
    }
    return {
      status: 'ok',
      conversationId: chatResult.conversationId,
      decision: {
        tool: null,
        arguments: {},
        confidence: chatResult.confidence,
      },
      requiresConfirmation: false,
      result: {
        messageId: chatResult.messageId,
        answer: chatResult.answer,
        sources: chatResult.sources,
        confidence: chatResult.confidence,
        generatedAt: chatResult.generatedAt,
        model: chatResult.model,
      },
    };
  }

  /** Shared by both the immediate-execution (read tool) path and the
   * confirmed-execution (write tool) path — execute, summarize, persist,
   * respond. One place, not two copies, same "no duplicated logic
   * between decide and confirm" discipline Sprint 11's
   * `ChatService.generateAndPersist` already established for
   * send/regenerate. */
  private async runToolAndRespond(
    conversationId: string,
    organizationId: string,
    userId: string,
    query: string,
    tool: ToolDefinition,
    args: ValidatedToolArguments,
  ): Promise<AgentResponse> {
    const toolResult: ToolExecutionResult = await this.toolExecutor.execute(
      tool.name,
      args,
      organizationId,
      userId,
    );

    await this.notifyToolExecuted(
      organizationId,
      userId,
      conversationId,
      tool.name,
    );

    const generation = await this.aiService.generateToolResponse(
      'tool-response',
      {
        query,
        toolName: tool.name,
        toolArguments: JSON.stringify(args),
        toolResult: JSON.stringify(toolResult),
      },
      { entityType: 'agent', entityId: conversationId },
    );

    if (generation.status === 'unavailable') {
      return {
        status: 'unavailable',
        conversationId,
        message: generation.message,
      };
    }

    const metadata = {
      confidence: generation.confidence,
      toolResult,
    } as unknown as Prisma.InputJsonValue;
    const message = await this.messagesRepository.create({
      conversationId,
      role: 'ASSISTANT',
      content: generation.answer,
      metadata,
    });
    await this.conversationsRepository.touch(conversationId);

    return {
      status: 'ok',
      conversationId,
      decision: {
        tool: tool.name,
        arguments: args,
        confidence: generation.confidence,
      },
      requiresConfirmation: false,
      result: {
        messageId: message.id,
        answer: generation.answer,
        sources: [],
        confidence: generation.confidence,
        toolResult,
        generatedAt: message.createdAt.toISOString(),
        model: generation.model,
      },
    };
  }

  /** Sprint 14 — fired as soon as the tool call itself finishes (success
   * or failure both count as "the agent executed a tool"; a failed tool
   * is still an action worth surfacing, not a silent no-op), not gated
   * on whether `generateToolResponse` afterward succeeds. Never allowed
   * to throw back into the caller — same "notification failures must
   * never break a real feature" rule every other `emitWorkflowEvent`-
   * shaped method in this codebase follows. */
  private async notifyToolExecuted(
    organizationId: string,
    userId: string,
    conversationId: string,
    toolName: string,
  ): Promise<void> {
    try {
      await this.eventEmitter.emitAsync('AGENT_TOOL_EXECUTED', {
        organizationId,
        userId,
        event: 'AGENT_TOOL_EXECUTED',
        entityType: 'conversation',
        entityId: conversationId,
        context: { toolName },
      });
    } catch {
      // Swallowed deliberately — see this method's doc comment.
    }
  }
}
