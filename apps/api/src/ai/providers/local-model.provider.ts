import { Injectable } from '@nestjs/common';
import type { AiProviderName } from '@agentcrm/types';
import { AiConfigService } from '../config/ai-config.service';
import { AiProviderError } from '../errors/ai-provider.error';
import type {
  AICompletionFinishReason,
  AICompletionRequest,
  AICompletionResponse,
  AIEmbeddingRequest,
  AIEmbeddingResponse,
} from '../interfaces/ai-provider.interface';
import { BaseAiProvider } from './base-ai-provider';

interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
}

interface OllamaChatResponse {
  model: string;
  message?: { role: string; content: string };
  done: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
}

interface OllamaEmbedResponse {
  model: string;
  embeddings?: number[][];
}

/**
 * The one Provider with a real implementation as of Sprint 7 (AI
 * Summaries) — talks to a locally-running Ollama server
 * (https://ollama.com) over its HTTP API. Ollama has no official Node
 * SDK; its HTTP contract *is* the integration point, the same way a
 * REST-only vendor would be integrated via `fetch` rather than treated
 * as unsupported. No credential is required — "configured" here means
 * "a server is expected to be reachable at OLLAMA_BASE_URL," not "a key
 * is present" (see AiConfigService.isProviderConfigured).
 *
 * Every Ollama-specific detail — its request/response JSON shape, its
 * `format: 'json'` flag, its connection-refused failure mode — is
 * translated at the edges of this class into the provider-agnostic
 * `AICompletionRequest`/`AICompletionResponse`/`AiProviderError` types.
 * Nothing above the AIProvider boundary (AiService, AiSummaryModule, any
 * business module) ever sees an Ollama-shaped object — swapping this for
 * a real OpenAiProvider/ClaudeProvider later requires touching only this
 * file's sibling, never a caller.
 */
@Injectable()
export class LocalModelProvider extends BaseAiProvider {
  readonly name: AiProviderName = 'local';

  constructor(config: AiConfigService) {
    super(config);
  }

  override complete(
    request: AICompletionRequest,
  ): Promise<AICompletionResponse> {
    return this.withRetry(() => this.callOllama(request));
  }

  override embed(request: AIEmbeddingRequest): Promise<AIEmbeddingResponse> {
    return this.withRetry(() => this.callOllamaEmbed(request));
  }

  /**
   * Retries live here, closest to the failure — see
   * docs/04_ARCHITECTURE.md §10 ("retried ... at the layer closest to
   * the failure, inside the Provider adapter"), not in AiService. Shared
   * by `complete()` and `embed()` (Sprint 9) — same backoff policy,
   * same retryable-reason set, only the underlying call differs.
   */
  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    const maxAttempts = this.config.retryCount + 1;
    let lastError: AiProviderError | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (err) {
        const normalized =
          err instanceof AiProviderError ? err : this.normalizeError(err);
        lastError = normalized;
        if (!this.isRetryable(normalized) || attempt === maxAttempts) {
          throw normalized;
        }
        await sleep(300 * 2 ** (attempt - 1));
      }
    }
    throw (
      lastError ??
      new AiProviderError(
        'provider_error',
        'Ollama request failed for an unknown reason.',
      )
    );
  }

  private async callOllama(
    request: AICompletionRequest,
  ): Promise<AICompletionResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    let response: Response;
    try {
      response = await fetch(`${this.config.ollamaBaseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: request.model,
          stream: false,
          // Qwen3 (this provider's default model) is a hybrid
          // reasoning model that otherwise spends its whole token
          // budget on a separate "thinking" field before ever writing
          // to `content` — with a bounded `num_predict`, that reliably
          // starves `content` down to empty (verified: a summary
          // request with thinking left on returned `content: ""` and
          // `done_reason: "length"`). `think: false` (Ollama ≥0.9)
          // disables that pass entirely, which is what actually makes
          // JSON-mode summaries work within a normal timeout — not a
          // performance nicety.
          think: false,
          messages: request.messages.map((m): OllamaChatMessage => ({
            role: m.role,
            content: m.content,
          })),
          format: request.responseFormat === 'json_object' ? 'json' : undefined,
          options: {
            temperature: request.temperature,
            num_predict: request.maxTokens,
          },
        }),
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AiProviderError(
          'timeout',
          `Ollama request timed out after ${this.config.timeoutMs}ms.`,
          err,
        );
      }
      throw new AiProviderError(
        'unreachable',
        `Could not reach Ollama at ${this.config.ollamaBaseUrl}. Is it running ("ollama serve")?`,
        err,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      if (response.status === 404) {
        throw new AiProviderError(
          'provider_error',
          `Ollama model "${request.model}" is not available locally — run "ollama pull ${request.model}".`,
          body,
        );
      }
      if (response.status === 429) {
        throw new AiProviderError(
          'rate_limited',
          'Ollama is busy handling too many concurrent requests.',
          body,
        );
      }
      throw new AiProviderError(
        'provider_error',
        `Ollama returned HTTP ${response.status}.`,
        body,
      );
    }

    let payload: OllamaChatResponse;
    try {
      payload = (await response.json()) as OllamaChatResponse;
    } catch (err) {
      throw new AiProviderError(
        'invalid_response',
        'Ollama returned a response that was not valid JSON.',
        err,
      );
    }

    const content = payload.message?.content;
    if (!content) {
      throw new AiProviderError(
        'invalid_response',
        'Ollama returned an empty completion.',
      );
    }

    return {
      content,
      model: payload.model,
      finishReason: mapFinishReason(payload.done_reason),
      usage:
        payload.prompt_eval_count !== undefined &&
        payload.eval_count !== undefined
          ? {
              promptTokens: payload.prompt_eval_count,
              completionTokens: payload.eval_count,
              totalTokens: payload.prompt_eval_count + payload.eval_count,
            }
          : undefined,
    };
  }

  /**
   * `/api/embed` (not the older `/api/embeddings`) — it accepts a batch
   * (`input: string[]`) in one request and returns one vector per input
   * in the same order, verified against a live server before wiring this
   * in. Batching here is what lets DocumentIngestionService embed every
   * chunk of a document in a single round trip instead of one Ollama
   * call per chunk.
   */
  private async callOllamaEmbed(
    request: AIEmbeddingRequest,
  ): Promise<AIEmbeddingResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    let response: Response;
    try {
      response = await fetch(`${this.config.ollamaBaseUrl}/api/embed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ model: request.model, input: request.input }),
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AiProviderError(
          'timeout',
          `Ollama embedding request timed out after ${this.config.timeoutMs}ms.`,
          err,
        );
      }
      throw new AiProviderError(
        'unreachable',
        `Could not reach Ollama at ${this.config.ollamaBaseUrl}. Is it running ("ollama serve")?`,
        err,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      if (response.status === 404) {
        throw new AiProviderError(
          'provider_error',
          `Ollama embedding model "${request.model}" is not available locally — run "ollama pull ${request.model}".`,
          body,
        );
      }
      if (response.status === 429) {
        throw new AiProviderError(
          'rate_limited',
          'Ollama is busy handling too many concurrent requests.',
          body,
        );
      }
      throw new AiProviderError(
        'provider_error',
        `Ollama returned HTTP ${response.status}.`,
        body,
      );
    }

    let payload: OllamaEmbedResponse;
    try {
      payload = (await response.json()) as OllamaEmbedResponse;
    } catch (err) {
      throw new AiProviderError(
        'invalid_response',
        'Ollama returned a response that was not valid JSON.',
        err,
      );
    }

    if (
      !payload.embeddings ||
      payload.embeddings.length !== request.input.length
    ) {
      throw new AiProviderError(
        'invalid_response',
        `Ollama returned ${payload.embeddings?.length ?? 0} embedding(s) for ${request.input.length} input(s).`,
      );
    }

    return { embeddings: payload.embeddings, model: payload.model };
  }

  private isRetryable(error: AiProviderError): boolean {
    return (
      error.reason === 'timeout' ||
      error.reason === 'unreachable' ||
      error.reason === 'rate_limited'
    );
  }

  private normalizeError(err: unknown): AiProviderError {
    return new AiProviderError(
      'provider_error',
      'Unexpected error calling Ollama.',
      err,
    );
  }
}

function mapFinishReason(reason: string | undefined): AICompletionFinishReason {
  return reason === 'length' ? 'length' : 'stop';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
