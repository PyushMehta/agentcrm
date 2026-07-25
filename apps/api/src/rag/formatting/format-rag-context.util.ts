import type { RetrievedChunk } from '../retrieval.service';

// Per-chunk cap when stuffed into the prompt — independent of
// ChunkingService's own ~1000-char chunk size, so the total prompt
// context stays predictable (TOP_K chunks × this) regardless of how
// large an individual stored chunk is.
const CONTEXT_CHUNK_CHARS = 800;
// Shorter cap for the source preview shown to the end user alongside
// the answer — a citation snippet, not the full excerpt fed to the model.
const SOURCE_PREVIEW_CHARS = 220;

/** Numbered excerpts for the `{{context}}` prompt variable — see `rag-answer.template.ts`. */
export function formatChunksForPrompt(chunks: RetrievedChunk[]): string {
  return chunks
    .map(
      (chunk, index) =>
        `[${index + 1}] ${truncate(chunk.content, CONTEXT_CHUNK_CHARS)}`,
    )
    .join('\n\n');
}

export function previewChunk(content: string): string {
  return truncate(content, SOURCE_PREVIEW_CHARS);
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
