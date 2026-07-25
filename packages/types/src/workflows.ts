/**
 * Automation Workflow shapes shared between apps/api (Workflows module)
 * and apps/web (the /automation pages) — see docs/PRODUCT_STRUCTURE.md
 * §3. Same conventions as every other domain file here: plain types, not
 * the source of validation truth (that's apps/api's class-validator
 * DTOs); `WorkflowEvent`/`WorkflowActionType` mirror the enums in
 * prisma/schema.prisma.
 *
 * Sprint 10 note: a Workflow's `condition` is deliberately a single
 * optional `{field, value}` equality check, not an arbitrary rule tree —
 * see prisma/schema.prisma's Workflow comment and the sprint's own
 * "Simple forms only. No drag-and-drop builder" requirement.
 */
import type { ActivityType } from './activities';

export const WORKFLOW_EVENTS = [
  'DEAL_CREATED',
  'DEAL_UPDATED',
  'DEAL_STAGE_CHANGED',
  'COMPANY_CREATED',
  'CONTACT_CREATED',
] as const;
export type WorkflowEvent = (typeof WORKFLOW_EVENTS)[number];

export const WORKFLOW_ACTION_TYPES = [
  'CREATE_ACTIVITY',
  'GENERATE_AI_EMAIL',
  'GENERATE_AI_NEXT_ACTION',
] as const;
export type WorkflowActionType = (typeof WORKFLOW_ACTION_TYPES)[number];

/** The field names a `condition` may check — a deliberately small, fixed
 * set drawn from what's actually available on the triggering event's
 * payload (see apps/api's WorkflowEventEntity), not arbitrary free text.
 * The frontend's condition field picker offers only these. */
export const WORKFLOW_CONDITION_FIELDS = [
  'stageName',
  'priority',
  'status',
  'companyIndustry',
  'contactStatus',
  'contactSource',
] as const;
export type WorkflowConditionField = (typeof WORKFLOW_CONDITION_FIELDS)[number];

export interface WorkflowCondition {
  field: WorkflowConditionField;
  /** Matched case-insensitively against the event payload's field —
   * see apps/api's condition-evaluator.util.ts. */
  value: string;
}

/** Config fields for a `CREATE_ACTIVITY` action. `{{dealName}}`,
 * `{{companyName}}`, `{{contactName}}`, and `{{stageName}}` in `title`/
 * `content` are substituted with the triggering event's data when
 * available — see apps/api's render-template.util.ts. `GENERATE_AI_EMAIL`
 * and `GENERATE_AI_NEXT_ACTION` actions take no config: their target
 * entity comes from the triggering event, not a stored field. */
export interface CreateActivityActionConfig {
  title: string;
  content?: string;
  activityType: ActivityType;
}

export interface WorkflowAction {
  id: string;
  type: WorkflowActionType;
  order: number;
  config: CreateActivityActionConfig | null;
}

export interface CreateWorkflowActionInput {
  type: WorkflowActionType;
  /** Required (and only meaningful) when `type` is `CREATE_ACTIVITY`. */
  title?: string;
  content?: string;
  activityType?: ActivityType;
}

export interface Workflow {
  id: string;
  name: string;
  description: string | null;
  event: WorkflowEvent;
  enabled: boolean;
  condition: WorkflowCondition | null;
  actions: WorkflowAction[];
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkflowInput {
  name: string;
  description?: string;
  event: WorkflowEvent;
  enabled?: boolean;
  condition?: WorkflowCondition;
  actions: CreateWorkflowActionInput[];
}

export type UpdateWorkflowInput = Partial<CreateWorkflowInput>;

export interface WorkflowsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  event?: WorkflowEvent;
  enabled?: boolean;
}

/** Optional sample field values for `POST /workflows/:id/test` — lets a
 * user dry-run a Workflow (enabled or not) against either a real
 * entity's id (so `CREATE_ACTIVITY` attaches to a real record) or purely
 * hypothetical field values, without needing a real CRM event to fire.
 * Every field is optional; an empty body still runs (`CREATE_ACTIVITY`
 * creates an unattached Activity, AI actions skip themselves and say
 * why) — see apps/api's WorkflowsController.test. */
export interface TestWorkflowInput {
  dealId?: string;
  dealName?: string;
  pipelineName?: string;
  stageName?: string;
  priority?: string;
  status?: string;
  companyId?: string;
  companyName?: string;
  companyIndustry?: string;
  contactId?: string;
  contactName?: string;
  contactStatus?: string;
  contactSource?: string;
}

export interface WorkflowActionResult {
  actionId: string;
  type: WorkflowActionType;
  status: 'success' | 'skipped' | 'failed';
  message: string;
}

/** The synchronous result of running one Workflow's actions — returned
 * by `POST /workflows/:id/test` (and, internally, computed the same way
 * for automatic event-triggered runs, just not returned anywhere since
 * nothing is waiting on an HTTP response for those — see
 * WorkflowsService.handleEvent). */
export interface WorkflowExecutionResult {
  workflowId: string;
  /** False when the Workflow's `condition` didn't match — `actions` is
   * empty in that case, since nothing ran. */
  matched: boolean;
  executedAt: string;
  actions: WorkflowActionResult[];
}
