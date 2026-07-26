export type PromptCategory =
  'summary' | 'coaching' | 'recommendation' | 'chat' | 'tool' | 'scoring';

/**
 * A reusable prompt, registered once in the Prompt Registry and rendered
 * on demand by the Prompt Builder — never hardcoded inline inside a
 * Service. `userPromptTemplate` uses `{{variableName}}` placeholders;
 * `requiredVariables` lets the builder fail fast with a clear error if a
 * caller forgets one, instead of silently sending a prompt with a literal
 * "{{dealName}}" in it to a model.
 */
export interface PromptTemplate {
  id: string;
  description: string;
  category: PromptCategory;
  systemPrompt: string;
  userPromptTemplate: string;
  requiredVariables: string[];
  /**
   * Whether this template's response should be requested as a single
   * JSON object (see AICompletionRequest.responseFormat) — set by the
   * template itself, not by the caller, so "this prompt returns
   * structured data" is a fact about the prompt, declared once, not a
   * flag every call site has to remember to pass. Sprint 7's five
   * summary templates set this to `'json_object'`; templates built for
   * a human-readable response (sales-coaching, next-best-action) stay
   * `'text'`.
   */
  responseFormat: 'text' | 'json_object';
}
