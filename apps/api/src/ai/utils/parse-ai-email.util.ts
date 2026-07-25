import { AiProviderError } from '../errors/ai-provider.error';
import { clamp } from './text-clamp.util';

const MAX_SUBJECT_CHARS = 150;
const MAX_BODY_CHARS = 3000;

export interface ParsedAiEmailDraft {
  subject: string;
  body: string;
}

/**
 * Validates and clamps a Provider's raw `content` into `{subject, body}`
 * for the one Sprint 8 endpoint that drafts prose rather than a
 * recommendation (`GET /ai/sales/contacts/:id/email`). Both fields are
 * required — an email draft missing either isn't usable. `body` gets a
 * longer clamp than any other structured field in this codebase (an
 * email is meant to be read as prose, not a bullet list).
 */
export function parseAiEmailContent(raw: string): ParsedAiEmailDraft {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new AiProviderError(
      'invalid_response',
      'Model did not return valid JSON.',
    );
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AiProviderError(
      'invalid_response',
      'Model response was not a JSON object.',
    );
  }

  const obj = data as Record<string, unknown>;
  if (typeof obj.subject !== 'string' || obj.subject.trim().length === 0) {
    throw new AiProviderError(
      'invalid_response',
      'Model response is missing a non-empty "subject" string.',
    );
  }
  if (typeof obj.body !== 'string' || obj.body.trim().length === 0) {
    throw new AiProviderError(
      'invalid_response',
      'Model response is missing a non-empty "body" string.',
    );
  }

  return {
    subject: clamp(obj.subject.trim(), MAX_SUBJECT_CHARS),
    body: clamp(obj.body.trim(), MAX_BODY_CHARS),
  };
}
