import type { ToolDefinition } from '../../interfaces/tool-definition.interface';

/**
 * Sprint 12 addition — the last of the six READ tools the sprint brief
 * names (`find_contact`/`find_company`/`find_deals`/`find_activities`/
 * `search_crm` were already scaffolded in Sprint 6). Looks up one
 * Pipeline by id or by name, including its Stages — the shape an agent
 * needs before it can meaningfully call `create_deal`/`update_deal`
 * (both require a real `pipelineId`/`stageId`).
 */
export const getPipelineTool: ToolDefinition = {
  name: 'get_pipeline',
  description:
    'Look up a pipeline (by id or name) and its stages, e.g. to find the right pipelineId/stageId before creating or moving a deal.',
  category: 'read',
  parameters: {
    pipelineId: {
      type: 'string',
      description: 'Exact pipeline id, if known.',
      required: false,
    },
    name: {
      type: 'string',
      description:
        'Pipeline name or partial match text, if the id is not known.',
      required: false,
    },
  },
  requiredPermission: 'pipeline:read',
};
