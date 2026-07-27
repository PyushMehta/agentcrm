import { Injectable, Logger, NotImplementedException } from '@nestjs/common';
import type {
  AiDuplicateScoreResponse,
  AiEmailDraftResponse,
  AiLeadScoreResponse,
  AiRecommendationResponse,
  AiSummaryResponse,
} from '@agentcrm/types';
import { AiConfigService } from './config/ai-config.service';
import { ModelRouterService } from './model-router/model-router.service';
import { PromptRegistryService } from './prompts/prompt-registry.service';
import { PromptBuilderService } from './prompts/prompt-builder.service';
import { AiProviderError } from './errors/ai-provider.error';
import { parseAiSummaryContent } from './utils/parse-ai-summary.util';
import { parseAiRecommendationContent } from './utils/parse-ai-recommendation.util';
import { parseAiLeadScoreContent } from './utils/parse-ai-lead-score.util';
import { parseAiDuplicateScoreContent } from './utils/parse-ai-duplicate-score.util';
import { parseAiEmailContent } from './utils/parse-ai-email.util';
import {
  parseAiRagAnswerContent,
  type ParsedAiRagAnswer,
} from './utils/parse-ai-rag-answer.util';
import {
  parseAiChatContent,
  type ParsedAiChatAnswer,
} from './utils/parse-ai-chat.util';
import {
  parseAiToolDecisionContent,
  type ParsedAiToolDecision,
} from './utils/parse-ai-tool-decision.util';
import { AI_LAYER_VERSION } from './ai.constants';
import { AiHealthResponseDto } from './dto/ai-health-response.dto';

/** Identifies the caller for logging only — never the data being summarized. See generateSummary. */
export interface AiGenerationContext {
  entityType: string;
  entityId: string;
}

/**
 * Result of `AiService.embed()` — same graceful-degradation shape as
 * every generation method, deliberately not exported via
 * `@agentcrm/types`: embeddings never cross the API boundary to the
 * frontend (see README.md "RAG Knowledge Base §Security" — "never
 * expose raw embeddings"), so this type only needs to be known inside
 * apps/api.
 */
export interface AiEmbedSuccess {
  status: 'ok';
  embeddings: number[][];
  model: string;
}
export interface AiEmbedUnavailable {
  status: 'unavailable';
  message: string;
}
export type AiEmbedResult = AiEmbedSuccess | AiEmbedUnavailable;

/**
 * The only entry point any business module is allowed to call into the
 * AI layer (docs/04_ARCHITECTURE.md §6) — never a Provider or the
 * ModelRouter directly. It exposes intent-level operations, not a raw
 * "send this prompt" primitive: `generateSummary` is the first such
 * intent (Sprint 7, AI Summaries); still no generic `complete()` is
 * exposed here, to keep provider-shaped primitives out of the Business
 * Layer.
 *
 * `generateSummary` is also where "AI failures must never break the CRM"
 * (docs/04_ARCHITECTURE.md §10) is enforced, centrally, once — every
 * `AiSummaryModule` service calls this and gets back a well-formed
 * `AiSummaryResponse` no matter what goes wrong inside the AI layer
 * (provider unreachable, timeout, rate limit, malformed model output).
 * Only a genuine programming mistake in the caller (an unknown
 * `templateId`, a missing required prompt variable) is allowed to
 * surface as an actual exception — those are bugs to fix, not runtime
 * conditions to degrade gracefully around.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly config: AiConfigService,
    private readonly modelRouter: ModelRouterService,
    private readonly promptRegistry: PromptRegistryService,
    private readonly promptBuilder: PromptBuilderService,
  ) {}

  getHealth(): AiHealthResponseDto {
    const provider = this.modelRouter.resolve();
    const dto = new AiHealthResponseDto();
    dto.provider = provider.name;
    dto.model = this.config.model;
    dto.streamingEnabled = this.config.streamingEnabled;
    dto.version = AI_LAYER_VERSION;
    dto.providerConfigured = provider.isConfigured();
    return dto;
  }

  /**
   * Renders `templateId` with `variables`, calls the active Provider, and
   * validates/clamps the result into a structured summary. `variables`
   * may contain customer data (contact names, deal notes, activity
   * content) — this method never logs it; only `context` (entity type +
   * id) and outcome/timing are logged, per the sprint's "never log
   * prompts containing customer data" requirement.
   */
  generateSummary(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
  ): Promise<AiSummaryResponse> {
    return this.generateStructured(
      templateId,
      variables,
      context,
      'summary',
      parseAiSummaryContent,
      'AI summary unavailable.',
    );
  }

  /**
   * Same contract as `generateSummary`, different output shape (Sprint
   * 8 — AI Sales Assistant): a single recommendation
   * (title/summary/reasoning/actions) rather than a status digest. Used
   * by `deal-next-action`, `deal-coaching`, `deal-risk-analysis`, and
   * `deal-followup` — four prompts, one shape, one parser.
   */
  generateRecommendation(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
  ): Promise<AiRecommendationResponse> {
    return this.generateStructured(
      templateId,
      variables,
      context,
      'recommendation',
      parseAiRecommendationContent,
      'AI recommendation unavailable.',
    );
  }

  /**
   * Same contract again, `{subject, body}` shape — the one Sprint 8
   * endpoint that drafts prose instead of a recommendation. Per
   * docs/01_PRD.md FR-8/FR-15, this is a draft only: the frontend never
   * sends it, a human copies and sends it themselves.
   */
  generateEmailDraft(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
  ): Promise<AiEmailDraftResponse> {
    return this.generateStructured(
      templateId,
      variables,
      context,
      'email draft',
      parseAiEmailContent,
      'AI draft unavailable.',
    );
  }

  /**
   * Same contract again, `{answer, confidence}` shape (Sprint 9 — RAG
   * Knowledge Base). Deliberately does **not** return `sources` — the
   * caller (`RagAnswerService`) attaches those itself from real
   * retrieval results; see `ParsedAiRagAnswer`'s doc comment for why.
   */
  generateRagAnswer(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
  ): Promise<
    | ({ status: 'ok'; generatedAt: string; model: string } & ParsedAiRagAnswer)
    | { status: 'unavailable'; message: string }
  > {
    return this.generateStructured(
      templateId,
      variables,
      context,
      'rag answer',
      parseAiRagAnswerContent,
      'AI answer unavailable.',
    );
  }

  /**
   * Same contract again, `{answer, confidence}` shape (Sprint 11 — AI
   * Chat Assistant) — structurally identical to `generateRagAnswer`,
   * kept as its own method (not a thin alias) because it's a distinct
   * intent-level operation or the "no chat-specific method" review
   * question writes itself: `variables` carries `history` in addition to
   * `query`/`context`, and the two are backed by different prompt
   * templates (`chat-answer` vs `rag-answer`) that could diverge further
   * later (e.g. a stricter conciseness instruction for chat) without
   * this method's callers ever knowing. Deliberately does **not** return
   * `sources` — same reasoning as `generateRagAnswer`; `ChatService`
   * attaches those itself from real retrieval results.
   */
  generateChatAnswer(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
  ): Promise<
    | ({
        status: 'ok';
        generatedAt: string;
        model: string;
      } & ParsedAiChatAnswer)
    | { status: 'unavailable'; message: string }
  > {
    return this.generateStructured(
      templateId,
      variables,
      context,
      'chat answer',
      parseAiChatContent,
      'AI assistant unavailable.',
    );
  }

  /**
   * `{tool, arguments, confidence}` shape (Sprint 12 — AI Agent / Tool
   * Calling) — the one step in the whole tool-calling flow allowed to
   * ask the model "should a tool be called here." Deliberately the most
   * permissive `generate*` method in terms of what counts as a *valid*
   * result: `tool: null` (see `ParsedAiToolDecision`) is not a failure,
   * it's the model saying "no tool needed" — only a genuine provider/
   * network failure or unparseable-as-JSON response reaches this
   * method's own `status: 'unavailable'` branch. `AgentService` never
   * calls a Provider or the ModelRouter directly to make this decision —
   * same invariant every AI-touching business service in this codebase
   * holds.
   */
  generateToolDecision(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
  ): Promise<
    | ({
        status: 'ok';
        generatedAt: string;
        model: string;
      } & ParsedAiToolDecision)
    | { status: 'unavailable'; message: string }
  > {
    return this.generateStructured(
      templateId,
      variables,
      context,
      'tool decision',
      parseAiToolDecisionContent,
      'AI assistant unavailable.',
    );
  }

  /**
   * `{answer, confidence}` shape (Sprint 12) — turns a tool's execution
   * result into a natural-language reply. Structurally identical to
   * `generateChatAnswer`, so it reuses that method's exact parser
   * (`parseAiChatContent`) rather than a new one — only `tool-decision`
   * needed a bespoke parser this sprint (see
   * `parse-ai-tool-decision.util.ts`). Kept as its own method, not an
   * alias for `generateChatAnswer`, because it's backed by its own
   * prompt template (`tool-response`, with `toolName`/`toolArguments`/
   * `toolResult` variables `chat-answer` has no use for) and because
   * "answer grounded in a tool result" and "answer grounded in retrieved
   * document chunks" are distinct intents that happen to share a
   * response shape today — collapsing them into one method would make a
   * future divergence (e.g. a stricter no-embellishment instruction for
   * tool results) a breaking change for both call sites instead of one.
   */
  generateToolResponse(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
  ): Promise<
    | ({
        status: 'ok';
        generatedAt: string;
        model: string;
      } & ParsedAiChatAnswer)
    | { status: 'unavailable'; message: string }
  > {
    return this.generateStructured(
      templateId,
      variables,
      context,
      'tool response',
      parseAiChatContent,
      'AI assistant unavailable.',
    );
  }

  /**
   * `{score, reason}` shape (Sprint 15 — Lead Management). Same contract
   * as `generateRecommendation` — a single structured assessment, not a
   * status digest — scoring a Contact's likelihood to convert. Never
   * writes to `Contact.leadScore` itself; that's `LeadsService`'s job,
   * only after the caller explicitly persists via `PATCH
   * /leads/:id/score` (see README.md "Lead Management §Why
   * GET /ai/leads/:id/score is separate from PATCH").
   */
  generateLeadScore(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
  ): Promise<AiLeadScoreResponse> {
    return this.generateStructured(
      templateId,
      variables,
      context,
      'lead score',
      parseAiLeadScoreContent,
      'Lead scoring unavailable.',
    );
  }

  /**
   * `{score, reasoning, matchedFields}` shape (Sprint 18 — Duplicate
   * Detection & Merge). Same contract as `generateLeadScore` — a
   * single structured assessment of two records, never persisted by
   * this method itself. `DuplicateDetectionService` calls this for the
   * AI-scoring path and falls back to `scoreWithRules` (a pure,
   * always-available in-process function — no AiService involvement at
   * all) whenever this returns `status: 'unavailable'`, so a duplicate
   * scan never fails outright just because no AI provider is
   * configured.
   */
  generateDuplicateScore(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
  ): Promise<AiDuplicateScoreResponse> {
    return this.generateStructured(
      templateId,
      variables,
      context,
      'duplicate score',
      parseAiDuplicateScoreContent,
      'Duplicate scoring unavailable.',
    );
  }

  /**
   * Text → vectors (Sprint 9). Not routed through `generateStructured`
   * — embeddings have no prompt template, no chat-completion shape, and
   * nothing to JSON-parse, so forcing them through that machinery would
   * add ceremony, not consistency. What *is* shared with every
   * `generate*` method: the same "never crash" contract
   * (`AiEmbedResult`'s `status: 'ok' | 'unavailable'`), the same
   * `describeFailure` reason vocabulary, and the same rule that `texts`
   * (chunk content, potentially sensitive) is never logged — only how
   * many strings were embedded.
   */
  async embed(
    texts: string[],
    context: AiGenerationContext,
  ): Promise<AiEmbedResult> {
    const startedAt = Date.now();
    try {
      const provider = this.modelRouter.resolve();
      if (!provider.isConfigured()) {
        throw new AiProviderError(
          'not_configured',
          `${provider.name} provider has no credential/endpoint configured.`,
        );
      }

      const response = await provider.embed({
        input: texts,
        model: this.config.embeddingModel,
      });

      this.logger.log(
        `embed ok count=${texts.length} entity=${context.entityType}:${context.entityId} provider=${provider.name} durationMs=${Date.now() - startedAt}`,
      );

      return {
        status: 'ok',
        embeddings: response.embeddings,
        model: response.model,
      };
    } catch (err) {
      const reason = this.describeFailure(err);
      this.logger.warn(
        `embed unavailable count=${texts.length} entity=${context.entityType}:${context.entityId} reason=${reason} durationMs=${Date.now() - startedAt}`,
      );
      return {
        status: 'unavailable',
        message: 'Embedding generation unavailable.',
      };
    }
  }

  /**
   * The one place PromptRegistry → PromptBuilder → ModelRouter →
   * Provider → validate is actually wired up — every public
   * `generate*` method above is a one-line call into this. Extracted
   * once three call sites (Sprint 7's `generateSummary` plus this
   * sprint's two new methods) would otherwise have triplicated the same
   * try/catch/logging shape; the *parsing* still differs per method
   * (that's the `parse` parameter), which is the only real difference
   * between "a summary," "a recommendation," and "an email draft."
   *
   * `label` only affects log line text (`"summary ok"` vs
   * `"recommendation ok"`) — never anything semantic.
   */
  private async generateStructured<T extends object>(
    templateId: string,
    variables: Record<string, string>,
    context: AiGenerationContext,
    label: string,
    parse: (raw: string) => T,
    unavailableMessage: string,
  ): Promise<
    | ({ status: 'ok'; generatedAt: string; model: string } & T)
    | { status: 'unavailable'; message: string }
  > {
    const startedAt = Date.now();
    const template = this.promptRegistry.get(templateId); // unknown id = caller bug, let it throw (500)
    const messages = this.promptBuilder.build(template, variables); // missing variable = caller bug, let it throw (500)

    try {
      const provider = this.modelRouter.resolve();
      if (!provider.isConfigured()) {
        throw new AiProviderError(
          'not_configured',
          `${provider.name} provider has no credential/endpoint configured.`,
        );
      }

      const completion = await provider.complete({
        messages,
        model: this.config.model,
        temperature: this.config.temperature,
        maxTokens: this.config.maxTokens,
        responseFormat: template.responseFormat,
      });

      const parsed = parse(completion.content);

      this.logger.log(
        `${label} ok template=${templateId} entity=${context.entityType}:${context.entityId} provider=${provider.name} durationMs=${Date.now() - startedAt}`,
      );

      return {
        status: 'ok',
        ...parsed,
        generatedAt: new Date().toISOString(),
        model: completion.model,
      };
    } catch (err) {
      const reason = this.describeFailure(err);
      this.logger.warn(
        `${label} unavailable template=${templateId} entity=${context.entityType}:${context.entityId} reason=${reason} durationMs=${Date.now() - startedAt}`,
      );
      return { status: 'unavailable', message: unavailableMessage };
    }
  }

  /**
   * Any AI-layer failure degrades gracefully — a Provider that's
   * genuinely down, unconfigured, or slow is an operational condition,
   * not a bug. `NotImplementedException` is included here deliberately:
   * it's how an unimplemented stub Provider (OpenAI/Claude/Gemini as of
   * this sprint) fails, and switching `AI_PROVIDER` to one of them
   * should degrade the same way a real outage would, not 500.
   */
  private describeFailure(err: unknown): string {
    if (err instanceof AiProviderError) return err.reason;
    if (err instanceof NotImplementedException) return 'not_implemented';
    throw err;
  }
}
