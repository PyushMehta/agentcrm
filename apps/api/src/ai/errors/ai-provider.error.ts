/**
 * Every failure mode a Provider or AiService can hit, normalized to one
 * small vocabulary. This is the type that makes "never leak
 * provider-specific code outside the Provider" concrete for errors, not
 * just for request/response shapes: `LocalModelProvider` catches
 * Ollama-specific failures (connection refused, model not pulled, a
 * non-2xx HTTP response) and rethrows one of these — nothing above the
 * Provider boundary (AiService, AiSummaryModule, a controller) ever
 * needs to know what shape an Ollama error looks like, and a future
 * ClaudeProvider or OpenAiProvider normalizes its own SDK's errors into
 * the exact same vocabulary.
 */
export type AiProviderErrorReason =
  | 'not_configured'
  | 'timeout'
  | 'rate_limited'
  | 'unreachable'
  | 'invalid_response'
  | 'provider_error';

export class AiProviderError extends Error {
  constructor(
    public readonly reason: AiProviderErrorReason,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}
