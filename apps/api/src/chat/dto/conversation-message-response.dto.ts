import type {
  ConversationMessage as ConversationMessageShape,
  ChatSource,
  RagConfidenceLevel,
} from '@agentcrm/types';
import type { ConversationMessage } from '@prisma/client';

interface StoredMessageMetadata {
  sources?: ChatSource[];
  confidence?: RagConfidenceLevel;
}

/**
 * Shapes a ConversationMessage for the wire. `metadata` (an untyped
 * `Json?` column) is read back into the typed `sources`/`confidence`
 * top-level fields the frontend actually renders — see the Prisma
 * schema's ConversationMessage comment for why sources/confidence live
 * inside `metadata` rather than as dedicated columns (an ASSISTANT-only
 * concern, USER/SYSTEM rows never populate it).
 */
export class ConversationMessageResponseDto implements ConversationMessageShape {
  id!: string;
  role!: ConversationMessageShape['role'];
  content!: string;
  sources!: ChatSource[] | null;
  confidence!: RagConfidenceLevel | null;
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
    dto.createdAt = message.createdAt.toISOString();
    return dto;
  }
}
