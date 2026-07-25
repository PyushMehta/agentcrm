import type { WorkflowEventEntity } from './interfaces/workflow-event.interface';

/** The only tokens a `CREATE_ACTIVITY` action's title/content may
 * reference — a fixed, small set (not arbitrary entity-field
 * interpolation) so a malformed or unexpected token is left as literal
 * text rather than silently dropped or throwing. */
const TEMPLATE_TOKENS: Record<string, keyof WorkflowEventEntity> = {
  dealName: 'dealName',
  companyName: 'companyName',
  contactName: 'contactName',
  stageName: 'stageName',
};

/**
 * Substitutes `{{dealName}}`, `{{companyName}}`, `{{contactName}}`, and
 * `{{stageName}}` in a `CREATE_ACTIVITY` action's title/content with the
 * triggering event's actual values — e.g. a workflow on
 * DEAL_STAGE_CHANGED can title its Activity "Deal {{dealName}} won!".
 * A token whose value isn't present on this event's entity is left as
 * literal text (never substituted with "undefined") — same "never crash,
 * degrade honestly" posture as the rest of this codebase's AI layer.
 */
export function renderWorkflowTemplate(
  text: string,
  entity: WorkflowEventEntity,
): string {
  return text.replace(/\{\{(\w+)\}\}/g, (match, token: string) => {
    const field = TEMPLATE_TOKENS[token];
    if (!field) return match;
    const value = entity[field];
    return typeof value === 'string' && value.length > 0 ? value : match;
  });
}
