import { NotImplementedException } from '@nestjs/common';
import type { AiProviderName } from '@agentcrm/types';
import type {
  AICompletionRequest,
  AICompletionResponse,
  AIEmbeddingRequest,
  AIEmbeddingResponse,
  AIProvider,
} from '../interfaces/ai-provider.interface';
import type { AiConfigService } from '../config/ai-config.service';

/**
 * Shared skeleton for every concrete Provider adapter. Each subclass
 * exists as a real, separately instantiable, DI-registered class — not
 * just a case in a switch statement — so that adding a fifth vendor is
 * "write one new class implementing AIProvider", never a change to
 * AiService, PromptBuilder, or any business module (Open/Closed
 * Principle, see docs/04_ARCHITECTURE.md §13).
 *
 * `complete()` is intentionally unimplemented here: this sprint builds
 * the abstraction and the swap-by-config mechanism, not a single line
 * that talks to an actual model vendor. See README.md "AI Architecture"
 * for why that line is deliberately not drawn yet.
 */
export abstract class BaseAiProvider implements AIProvider {
  protected constructor(protected readonly config: AiConfigService) {}

  abstract readonly name: AiProviderName;

  isConfigured(): boolean {
    return this.config.isProviderConfigured(this.name);
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- signature matches the AIProvider interface; the parameter is unused only because no provider is implemented yet.
  complete(request: AICompletionRequest): Promise<AICompletionResponse> {
    throw new NotImplementedException(
      `${this.name} provider is an architecture placeholder — Sprint 6 (AI Foundation) ships no live model integration. See README.md "AI Architecture".`,
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- same placeholder posture as complete() above.
  embed(request: AIEmbeddingRequest): Promise<AIEmbeddingResponse> {
    throw new NotImplementedException(
      `${this.name} provider does not implement embeddings. See README.md "RAG Knowledge Base".`,
    );
  }
}
