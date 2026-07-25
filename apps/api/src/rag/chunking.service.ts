import { Injectable } from '@nestjs/common';

export interface ChunkMetadata {
  sectionTitle?: string;
}

export interface ChunkResult {
  chunkIndex: number;
  content: string;
  metadata: ChunkMetadata | null;
}

// "Keep chunks reasonably small for local model usage" (Sprint 9 brief) —
// ~1000 chars (roughly 200-250 tokens) keeps a handful of retrieved
// chunks comfortably inside qwen3:4b's context alongside the question
// and instructions, while still large enough to carry real meaning (a
// couple of sentences of surrounding context, not a single clause).
const MAX_CHUNK_CHARS = 1000;
// Repeats the tail of the previous chunk at the head of the next one, so
// a sentence split across a chunk boundary still has surrounding
// context in at least one retrieved chunk.
const CHUNK_OVERLAP_CHARS = 150;
const HEADING_PATTERN = /^#{1,6}\s+(.+)$/;

/**
 * Pure text → chunks. No DB access, no AI calls — deliberately: chunking
 * is a string-manipulation concern, testable in isolation from
 * embedding or persistence (see `DocumentIngestionService`, which
 * orchestrates this + `EmbeddingService` + the repositories).
 *
 * Two-pass design: pack paragraphs into `MAX_CHUNK_CHARS`-sized chunks
 * first (splitting any single paragraph that's already oversized on its
 * own), *then* stitch overlap between the resulting chunks. Keeping
 * those passes separate avoids the packing loop having to reason about
 * overlap-in-progress — each pass does exactly one job.
 */
@Injectable()
export class ChunkingService {
  chunk(text: string): ChunkResult[] {
    const paragraphs = splitIntoParagraphs(text);
    if (paragraphs.length === 0) return [];

    const raw = packParagraphs(paragraphs);
    return attachOverlap(raw);
  }
}

function splitIntoParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

function packParagraphs(
  paragraphs: string[],
): { content: string; sectionTitle?: string }[] {
  const raw: { content: string; sectionTitle?: string }[] = [];
  let buffer: string[] = [];
  let bufferLen = 0;
  let sectionTitle: string | undefined;
  let bufferSectionTitle: string | undefined;

  const flush = () => {
    if (buffer.length === 0) return;
    raw.push({
      content: buffer.join('\n\n'),
      sectionTitle: bufferSectionTitle,
    });
    buffer = [];
    bufferLen = 0;
    bufferSectionTitle = sectionTitle;
  };

  for (const paragraph of paragraphs) {
    const heading = paragraph.match(HEADING_PATTERN);
    if (heading) sectionTitle = (heading[1] ?? '').trim();
    if (bufferSectionTitle === undefined) bufferSectionTitle = sectionTitle;

    for (const slice of splitIfOversized(paragraph)) {
      if (bufferLen > 0 && bufferLen + slice.length + 2 > MAX_CHUNK_CHARS) {
        flush();
      }
      buffer.push(slice);
      bufferLen += slice.length + 2;
    }
  }
  flush();

  return raw;
}

function attachOverlap(
  raw: { content: string; sectionTitle?: string }[],
): ChunkResult[] {
  return raw.map((r, i) => {
    const previous = i > 0 ? raw[i - 1] : undefined;
    const prevTail = previous
      ? tail(previous.content, CHUNK_OVERLAP_CHARS)
      : '';
    const content = prevTail ? `${prevTail}\n\n${r.content}` : r.content;
    return {
      chunkIndex: i,
      content,
      metadata: r.sectionTitle ? { sectionTitle: r.sectionTitle } : null,
    };
  });
}

function splitIfOversized(paragraph: string): string[] {
  if (paragraph.length <= MAX_CHUNK_CHARS) return [paragraph];
  const slices: string[] = [];
  for (let i = 0; i < paragraph.length; i += MAX_CHUNK_CHARS) {
    slices.push(paragraph.slice(i, i + MAX_CHUNK_CHARS));
  }
  return slices;
}

function tail(text: string, maxChars: number): string {
  return text.length > maxChars ? text.slice(-maxChars) : text;
}
