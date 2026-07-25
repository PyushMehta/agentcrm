import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_EMAIL_INSTRUCTIONS } from '../json-email-instructions';

export const contactFollowupEmailPromptTemplate: PromptTemplate = {
  id: 'contact-followup-email',
  description:
    'Drafts a follow-up email to a Contact — a draft only, never sent automatically.',
  category: 'recommendation',
  systemPrompt: `You are a sales assistant drafting a follow-up email on behalf of a sales rep. The draft will be reviewed and sent by a human — you are never sending it yourself. Write a concise, professional follow-up grounded only in the data given. ${JSON_EMAIL_INSTRUCTIONS}`,
  userPromptTemplate:
    'Contact: {{contactName}}\nTitle: {{jobTitle}}\nCompany: {{companyName}}\nDeals:\n{{dealContext}}\nRecent activity (most recent first):\n{{recentActivity}}',
  requiredVariables: [
    'contactName',
    'jobTitle',
    'companyName',
    'dealContext',
    'recentActivity',
  ],
  responseFormat: 'json_object',
};
