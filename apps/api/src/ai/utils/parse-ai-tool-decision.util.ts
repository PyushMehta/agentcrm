import type { RagConfidenceLevel } from '@agentcrm/types';
import { RAG_CONFIDENCE_LEVELS } from '@agentcrm/types';
import { AiProviderError } from '../errors/ai-provider.error';

const MAX_TOOL_NAME_CHARS = 100;
const DEFAULT_CONFIDENCE: RagConfidenceLevel = 'low';

export interface ParsedAiToolDecision {
  tool: string | null;
  arguments: Record<string, unknown>;
  confidence: RagConfidenceLevel;
}

/**
 * Validates the model's own `{tool, arguments, confidence}` output.
 * Deliberately the most permissive parser in this codebase: every other
 * `parse-ai-*` validator throws `invalid_response` when its one
 * load-bearing field (`answer`, `summary`, ...) is missing or malformed,
 * because there is no safe default for "the model didn't produce an
 * answer." Here there IS a safe default — `tool: null` means "no tool,
 * answer normally," which is both a completely valid outcome and the
 * exact behavior the sprint's "Invalid tool → AI replies normally" rule
 * requires. So `tool` degrades to `null` (never throws) on anything
 * malformed: missing JSON, a non-string `tool`, an empty string. Only a
 * response that isn't JSON *at all* still throws — even a tool-calling
 * decision has to be a JSON object to mean anything.
 *
 * Never validates that `tool` is an actually-registered tool name, or
 * that `arguments` match that tool's declared parameters — that's
 * `ToolValidationService`'s job (apps/api/src/agent/), which re-checks
 * everything this parser lets through against the real Tool Registry and
 * the caller's real permissions before anything executes.
 */
export function parseAiToolDecisionContent(raw: string): ParsedAiToolDecision {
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

  const tool =
    typeof obj.tool === 'string' && obj.tool.trim().length > 0
      ? obj.tool.trim().slice(0, MAX_TOOL_NAME_CHARS)
      : null;

  const args =
    obj.arguments &&
    typeof obj.arguments === 'object' &&
    !Array.isArray(obj.arguments)
      ? (obj.arguments as Record<string, unknown>)
      : {};

  const rawConfidence =
    typeof obj.confidence === 'string'
      ? obj.confidence.toLowerCase()
      : undefined;
  const confidence = (RAG_CONFIDENCE_LEVELS as readonly string[]).includes(
    rawConfidence ?? '',
  )
    ? (rawConfidence as RagConfidenceLevel)
    : DEFAULT_CONFIDENCE;

  return { tool, arguments: args, confidence };
}
