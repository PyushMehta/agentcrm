import type {
  ConversationMessage as ConversationMessageShape,
  ChatSource,
  RagConfidenceLevel,
  ToolExecutionResult,
} from '@agentcrm/types';
import type { ConversationMessage } from '@prisma/client';

interface StoredMessageMetadata {
  sources?: ChatSource[];
  confidence?: RagConfidenceLevel;
  // Sprint 12 addition — populated by AgentService for a message that
  // followed a tool execution. See ConversationMessageShape's doc
  // comment in packages/types/src/chat.ts.
  toolResult?: ToolExecutionResult;
}

/**
 * Shapes a ConversationMessage for the wire. `metadata` (an untyped
 * `Json?` column) is read back into the typed `sources`/`confidence`/
 * `toolResult` top-level fields the frontend actually renders — see the
 * Prisma schema's ConversationMessage comment for why these live inside
 * `metadata` rather than as dedicated columns (all ASSISTANT-only
 * concerns, USER/SYSTEM rows never populate any of them).
 */
export class ConversationMessageResponseDto implements ConversationMessageShape {
  id!: string;
  role!: ConversationMessageShape['role'];
  content!: string;
  sources!: ChatSource[] | null;
  confidence!: RagConfidenceLevel | null;
  toolResult!: ToolExecutionResult | null;
  createdAt!: string;

  static fromEntity(
    message: ConversationMessage,
  ): ConversationMessageResponseDto {
    const dto = new ConversationMessageResponseDto();
    const metadata = (message.metadata as StoredMessageMetadata | null) ?? null;
    dto.id = message.id;
    dto.role = message.role;
    dto.content = message.content;
    dto.sources = metadata?.sources ?? null;
    dto.confidence = metadata?.confidence ?? null;
    dto.toolResult = metadata?.toolResult ?? null;
    dto.createdAt = message.createdAt.toISOString();
    return dto;
  }
}
