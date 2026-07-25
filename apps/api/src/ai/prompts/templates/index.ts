import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { dealSummaryPromptTemplate } from './deal-summary.template';
import { companySummaryPromptTemplate } from './company-summary.template';
import { contactSummaryPromptTemplate } from './contact-summary.template';
import { pipelineSummaryPromptTemplate } from './pipeline-summary.template';
import { activitySummaryPromptTemplate } from './activity-summary.template';
import { salesCoachingPromptTemplate } from './sales-coaching.template';
import { nextBestActionPromptTemplate } from './next-best-action.template';

/**
 * Every built-in prompt template, registered into PromptRegistryService
 * at module init. Adding a new template is: write the file, add it here
 * — no other file changes, no touching PromptRegistryService itself.
 */
export const ALL_PROMPT_TEMPLATES: PromptTemplate[] = [
  dealSummaryPromptTemplate,
  companySummaryPromptTemplate,
  contactSummaryPromptTemplate,
  pipelineSummaryPromptTemplate,
  activitySummaryPromptTemplate,
  salesCoachingPromptTemplate,
  nextBestActionPromptTemplate,
];
