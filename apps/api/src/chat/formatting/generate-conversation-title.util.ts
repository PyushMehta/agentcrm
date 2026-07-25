const MAX_TITLE_CHARS = 60;

/**
 * Derives a Conversation's title directly from the first user message —
 * no AI call. The sprint's own Chat Flow lists "generate title" as a
 * step that happens before "save first message"/"retrieve RAG context",
 * i.e. from the raw message alone, not from anything the model produces
 * — an AI-generated title would need its own prompt call, doubling
 * first-message latency for a cosmetic label a user can already rename
 * via `PATCH /chat/conversations/:id/title`.
 */
export function generateConversationTitle(message: string): string {
  const collapsed = message.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) return 'New conversation';
  if (collapsed.length <= MAX_TITLE_CHARS) return collapsed;

  const truncated = collapsed.slice(0, MAX_TITLE_CHARS);
  const lastSpace = truncated.lastIndexOf(' ');
  const cut = lastSpace > 20 ? truncated.slice(0, lastSpace) : truncated;
  return `${cut}…`;
}
