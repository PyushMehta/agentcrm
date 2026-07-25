import type { WorkflowEventEntity } from './interfaces/workflow-event.interface';

/** Looser than `@agentcrm/types`' `WorkflowCondition` (plain `string`
 * field, not the narrow `WorkflowConditionField` union) — the stored
 * condition round-trips through a `Json` column, so by the time it
 * reaches this function it's already been decoded from persisted JSON,
 * not validated DTO input. */
export interface StoredWorkflowCondition {
  field: string;
  value: string;
}

/**
 * Evaluates a Workflow's single optional `{field, value}` condition
 * against the triggering event's entity data. No condition (`null`/
 * `undefined`) always matches — an unconditional Workflow just runs on
 * every occurrence of its event, e.g. "When Company is created." Matching
 * is a case-insensitive string equality check, deliberately not a rule
 * engine (contains/regex/comparison operators) — see prisma/schema.prisma's
 * Workflow comment for why: the sprint brief asks for "Simple forms only,"
 * and one flat equality check is what a plain HTML form can collect.
 *
 * A field the entity doesn't carry for this event (e.g. checking
 * `stageName` on a CONTACT_CREATED event) simply never matches — this is
 * a form-usability guard, not an execution safeguard (the frontend's
 * condition field picker only offers fields relevant to the selected
 * event in the first place).
 */
export function evaluateWorkflowCondition(
  condition: StoredWorkflowCondition | null | undefined,
  entity: WorkflowEventEntity,
): boolean {
  if (!condition) return true;

  const actual = (entity as Record<string, unknown>)[condition.field];
  // Every WorkflowEventEntity field is a string, boolean, null, or
  // undefined (never an object) — narrowed explicitly here so the
  // stringification below is provably safe, not just runtime-safe.
  if (typeof actual !== 'string' && typeof actual !== 'boolean') return false;

  return String(actual).toLowerCase() === condition.value.toLowerCase();
}
