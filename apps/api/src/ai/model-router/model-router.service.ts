import { Injectable } from '@nestjs/common';
import { AiConfigService } from '../config/ai-config.service';
import type { AIProvider } from '../interfaces/ai-provider.interface';
import { OpenAiProvider } from '../providers/openai.provider';
import { ClaudeProvider } from '../providers/claude.provider';
import { GeminiProvider } from '../providers/gemini.provider';
import { LocalModelProvider } from '../providers/local-model.provider';

/**
 * Resolves which Provider handles a given AI Service call — the "Model
 * Router" box in docs/04_ARCHITECTURE.md §6's AI Service → Model Router →
 * Provider → Tools chain. Every concrete Provider is registered in Nest's
 * DI container regardless of which one is active (see AiModule); the
 * router's only job is picking one based on AiConfigService, so
 * `AI_PROVIDER=gemini` in `.env` is the entire diff needed to switch
 * providers — no code path anywhere else branches on provider name.
 *
 * `resolve()` takes no feature argument yet because nothing in this
 * sprint has more than one AI feature to route between — the signature
 * is where a future per-feature override (e.g. Developer Mode's AI Model
 * Configuration letting "chat" and "summarization" use different models)
 * would plug in without changing every call site.
 */
@Injectable()
export class ModelRouterService {
  constructor(
    private readonly config: AiConfigService,
    private readonly openai: OpenAiProvider,
    private readonly claude: ClaudeProvider,
    private readonly gemini: GeminiProvider,
    private readonly local: LocalModelProvider,
  ) {}

  resolve(): AIProvider {
    switch (this.config.provider) {
      case 'openai':
        return this.openai;
      case 'claude':
        return this.claude;
      case 'gemini':
        return this.gemini;
      case 'local':
        return this.local;
    }
  }
}
