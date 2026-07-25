import type {
  CreateActivityActionConfig,
  Workflow as WorkflowShape,
  WorkflowAction as WorkflowActionShape,
  WorkflowCondition,
} from '@agentcrm/types';
import type { WorkflowWithRelations } from '../repositories/workflows.repository';

/**
 * Shapes a Workflow for the wire, matching the `Workflow` interface
 * shared with the frontend via @agentcrm/types — same pattern as every
 * other Response DTO in this codebase. `conditions` (stored as a plain
 * `{[field]: value}` JSON object — see WorkflowsRepository) is reshaped
 * back into the single `{field, value}` pair the frontend's simple form
 * actually edits.
 */
export class WorkflowResponseDto implements WorkflowShape {
  id!: string;
  name!: string;
  description!: string | null;
  event!: WorkflowShape['event'];
  enabled!: boolean;
  condition!: WorkflowCondition | null;
  actions!: WorkflowActionShape[];
  createdBy!: { id: string; name: string };
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(workflow: WorkflowWithRelations): WorkflowResponseDto {
    const dto = new WorkflowResponseDto();
    dto.id = workflow.id;
    dto.name = workflow.name;
    dto.description = workflow.description;
    dto.event = workflow.event;
    dto.enabled = workflow.enabled;
    dto.condition = parseCondition(workflow.conditions);
    dto.actions = workflow.actions.map((action) => ({
      id: action.id,
      type: action.type,
      order: action.order,
      config: (action.config as CreateActivityActionConfig | null) ?? null,
    }));
    dto.createdBy = {
      id: workflow.createdBy.id,
      name: workflow.createdBy.name,
    };
    dto.createdAt = workflow.createdAt.toISOString();
    dto.updatedAt = workflow.updatedAt.toISOString();
    return dto;
  }
}

function parseCondition(conditions: unknown): WorkflowCondition | null {
  if (!conditions || typeof conditions !== 'object') return null;
  const entries = Object.entries(conditions as Record<string, unknown>);
  const [field, value] = entries[0] ?? [];
  if (!field || typeof value !== 'string') return null;
  return { field: field as WorkflowCondition['field'], value };
}
