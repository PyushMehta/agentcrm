import type { ConversationMessage } from '@prisma/client';

// Per-message cap when stuffed into the prompt — bounds total prompt size
// regardless of how long an individual stored message is (same reasoning
// as format-rag-context.util.ts's CONTEXT_CHUNK_CHARS).
const HISTORY_MESSAGE_CHARS = 500;

/**
 * Renders the last N messages (already limited to `MAX_HISTORY` by
 * `ConversationMessagesRepository.findRecent` — this function does no
 * limiting of its own) as plain `ROLE: content` lines for the
 * `{{history}}` prompt variable. No summarization, no compression beyond
 * the per-message character cap — the sprint brief is explicit: "No
 * summarization. No long-term memory."
 */
export function formatConversationHistory(
  messages: ConversationMessage[],
): string {
  if (messages.length === 0) {
    return '(this is the first message in the conversation)';
  }
  return messages
    .map((message) => `${message.role}: ${truncate(message.content)}`)
    .join('\n');
}

function truncate(text: string): string {
  return text.length > HISTORY_MESSAGE_CHARS
    ? `${text.slice(0, HISTORY_MESSAGE_CHARS - 1)}…`
    : text;
}
