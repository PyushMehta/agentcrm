import type { AiProviderName } from '@agentcrm/types';
import type { ToolDefinition } from './tool-definition.interface';

/**
 * A single message in a conversation, provider-agnostic. This is the
 * normalized shape every Provider adapter speaks — a Provider translates
 * to/from its vendor's own wire format internally, so nothing above this
 * boundary (PromptBuilder, AiService, future business modules) ever needs
 * to know that OpenAI calls this field `content` and Anthropic nests it
 * differently.
 */
export interface AIProviderMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  /** Set only on role: 'tool' messages — which tool call this is a result for. */
  toolCallId?: string;
}

/** A model's request to invoke a registered Tool (see ToolDefinition). Not executed this sprint. */
export interface AIToolCall {
  id: string;
  toolName: string;
  arguments: Record<string, unknown>;
}

export interface AICompletionRequest {
  messages: AIProviderMessage[];
  model: string;
  temperature?: number;
  maxTokens?: number;
  /** Tools the model is allowed to call for this request — see ToolRegistryService. */
  tools?: ToolDefinition[];
  stream?: boolean;
  /**
   * `'json_object'` asks the provider to constrain output to a single
   * valid JSON object — used by AiService.generateSummary (Sprint 7) so a
   * PromptTemplate can declare "this response must be JSON" once, instead
   * of every prompt's text having to ask nicely and every caller having
   * to hope. A provider that can't honor this (an SDK/API without a JSON
   * mode) should still return its best-effort text — the caller is
   * responsible for parsing and validating either way (see
   * parseAiSummaryContent), this is a hint, not a schema contract.
   */
  responseFormat?: 'text' | 'json_object';
}

export type AICompletionFinishReason =
  'stop' | 'length' | 'tool_calls' | 'error';

export interface AICompletionUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AICompletionResponse {
  content: string;
  model: string;
  finishReason: AICompletionFinishReason;
  toolCalls?: AIToolCall[];
  usage?: AICompletionUsage;
}

/**
 * One chunk of a streamed completion. Providers that support streaming
 * (see AiConfigService.streamingEnabled) will eventually implement
 * `completeStream` yielding these — no provider does yet this sprint, this
 * shape just reserves the contract so a future implementation doesn't
 * have to touch every call site above it.
 */
export interface AICompletionChunk {
  delta: string;
  finishReason: AICompletionFinishReason | null;
}

export interface AIEmbeddingRequest {
  /** Batched — one call embeds every chunk of a document at once where possible (see LocalModelProvider.embed). */
  input: string[];
  model: string;
}

export interface AIEmbeddingResponse {
  /** `embeddings[i]` corresponds to `input[i]` — order preserved. */
  embeddings: number[][];
  model: string;
}

/**
 * The provider abstraction boundary. No business module, Service, or
 * controller anywhere in this codebase is permitted to import an LLM
 * vendor SDK directly — every model call goes through an implementation
 * of this interface, selected by ModelRouterService from AI_PROVIDER
 * config. Swapping OpenAI for Claude for a local model is a config
 * change (AI_PROVIDER=...), never a code change to a caller.
 *
 * See docs/04_ARCHITECTURE.md §6 — this is the "Provider" box in the
 * AI Service → Model Router → Provider → Tools chain.
 */
export interface AIProvider {
  readonly name: AiProviderName;

  /**
   * Whether this provider has what it needs to make a real call (an API
   * key present in the environment, or — for the local provider — no
   * credential required). Config presence, not a live connectivity
   * check; see AiConfigService.
   */
  isConfigured(): boolean;

  /**
   * Architecture placeholder — Sprint 6 wires the full request/response
   * contract but no provider implements a real call yet. Every
   * concrete provider rejects this with NotImplementedException so the
   * boundary is real and testable (callers already code against the
   * interface) without any outbound network call existing in the
   * codebase yet.
   */
  complete(request: AICompletionRequest): Promise<AICompletionResponse>;

  /**
   * Text → vector, for RAG (Sprint 9). Reserved since Sprint 6
   * (`AiConfigService.embeddingModel`) and finally implemented here —
   * this is docs/04_ARCHITECTURE.md §7's "embeddings ... routed through
   * the same Provider abstraction as any other model call" promise kept.
   * Same placeholder posture as `complete()`: real in `LocalModelProvider`
   * only, `NotImplementedException` everywhere else via `BaseAiProvider`.
   */
  embed(request: AIEmbeddingRequest): Promise<AIEmbeddingResponse>;
}
