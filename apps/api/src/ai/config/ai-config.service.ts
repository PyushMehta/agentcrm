import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AiProviderName } from '@agentcrm/types';
import type { EnvironmentVariables } from '../../config/env.validation';

/**
 * Typed, read-only view over the AI_* environment variables (see
 * src/config/env.validation.ts — every field there has a default, so this
 * service never throws for missing config). This is the single place
 * that reads `process.env` for anything AI-related; everything else in
 * the AI layer (providers, the model router, AiService) depends on this
 * service rather than ConfigService directly, so "how AI config is
 * sourced" can change (e.g. per-Organization overrides from a future
 * Developer Mode) without touching every consumer.
 */
@Injectable()
export class AiConfigService {
  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  get provider(): AiProviderName {
    return this.config.get('AI_PROVIDER', { infer: true });
  }

  get model(): string {
    return this.config.get('AI_MODEL', { infer: true });
  }

  get temperature(): number {
    return this.config.get('AI_TEMPERATURE', { infer: true });
  }

  get maxTokens(): number {
    return this.config.get('AI_MAX_TOKENS', { infer: true });
  }

  get timeoutMs(): number {
    return this.config.get('AI_TIMEOUT_MS', { infer: true });
  }

  get retryCount(): number {
    return this.config.get('AI_RETRY_COUNT', { infer: true });
  }

  get streamingEnabled(): boolean {
    return this.config.get('AI_STREAMING_ENABLED', { infer: true });
  }

  /** Reserved for the future RAG/embeddings pipeline — see docs/04_ARCHITECTURE.md §7. */
  get embeddingModel(): string {
    return this.config.get('AI_EMBEDDING_MODEL', { infer: true });
  }

  /** Only consumed by LocalModelProvider — see that class for why Ollama needs a base URL instead of a credential. */
  get ollamaBaseUrl(): string {
    return this.config.get('OLLAMA_BASE_URL', { infer: true });
  }

  /**
   * Whether the named provider has the credential it would need to make
   * a real call. Never returns or logs the credential itself — presence
   * only. The local provider has no credential requirement by design
   * (it targets a self-hosted model, not a hosted vendor API).
   */
  isProviderConfigured(provider: AiProviderName): boolean {
    switch (provider) {
      case 'openai':
        return Boolean(this.config.get('OPENAI_API_KEY', { infer: true }));
      case 'claude':
        return Boolean(this.config.get('ANTHROPIC_API_KEY', { infer: true }));
      case 'gemini':
        return Boolean(this.config.get('GEMINI_API_KEY', { infer: true }));
      case 'local':
        return true;
    }
  }
}
