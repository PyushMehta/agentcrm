import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { dealSummaryPromptTemplate } from './deal-summary.template';
import { companySummaryPromptTemplate } from './company-summary.template';
import { contactSummaryPromptTemplate } from './contact-summary.template';
import { pipelineSummaryPromptTemplate } from './pipeline-summary.template';
import { activitySummaryPromptTemplate } from './activity-summary.template';
import { salesCoachingPromptTemplate } from './sales-coaching.template';
import { nextBestActionPromptTemplate } from './next-best-action.template';
import { dealNextActionPromptTemplate } from './deal-next-action.template';
import { dealCoachingPromptTemplate } from './deal-coaching.template';
import { dealRiskAnalysisPromptTemplate } from './deal-risk-analysis.template';
import { dealFollowupPromptTemplate } from './deal-followup.template';
import { contactFollowupEmailPromptTemplate } from './contact-followup-email.template';
import { ragAnswerPromptTemplate } from './rag-answer.template';
import { chatAnswerPromptTemplate } from './chat-answer.template';
import { toolDecisionPromptTemplate } from './tool-decision.template';
import { toolResponsePromptTemplate } from './tool-response.template';
import { leadScoringPromptTemplate } from './lead-scoring.template';
import { duplicateScorerPromptTemplate } from './duplicate-scorer.template';

/**
 * Every built-in prompt template, registered into PromptRegistryService
 * at module init. Adding a new template is: write the file, add it here
 * — no other file changes, no touching PromptRegistryService itself.
 *
 * `salesCoachingPromptTemplate`/`nextBestActionPromptTemplate` (Sprint 6)
 * remain unused text-format leftovers — superseded in spirit by Sprint
 * 8's `deal-coaching`/`deal-next-action` (richer context, structured
 * JSON output, actually wired to an endpoint) but left in place rather
 * than deleted, since nothing asked for their removal and the registry
 * is additive by design.
 */
export const ALL_PROMPT_TEMPLATES: PromptTemplate[] = [
  dealSummaryPromptTemplate,
  companySummaryPromptTemplate,
  contactSummaryPromptTemplate,
  pipelineSummaryPromptTemplate,
  activitySummaryPromptTemplate,
  salesCoachingPromptTemplate,
  nextBestActionPromptTemplate,
  dealNextActionPromptTemplate,
  dealCoachingPromptTemplate,
  dealRiskAnalysisPromptTemplate,
  dealFollowupPromptTemplate,
  contactFollowupEmailPromptTemplate,
  ragAnswerPromptTemplate,
  chatAnswerPromptTemplate,
  toolDecisionPromptTemplate,
  toolResponsePromptTemplate,
  leadScoringPromptTemplate,
  duplicateScorerPromptTemplate,
];
