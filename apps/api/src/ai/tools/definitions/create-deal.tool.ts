import type { ToolDefinition } from '../../interfaces/tool-definition.interface';

export const createDealTool: ToolDefinition = {
  name: 'create_deal',
  description: 'Create a new deal in a given pipeline and stage.',
  category: 'write',
  parameters: {
    name: { type: 'string', description: 'Deal name.', required: true },
    pipelineId: {
      type: 'string',
      description: 'Pipeline the deal belongs to.',
      required: true,
    },
    stageId: {
      type: 'string',
      description: 'Starting stage within that pipeline.',
      required: true,
    },
    companyId: {
      type: 'string',
      description: 'Associated company, if any.',
      required: false,
    },
    primaryContactId: {
      type: 'string',
      description: 'Associated primary contact, if any.',
      required: false,
    },
    value: {
      type: 'number',
      description: "Deal value in the pipeline's currency.",
      required: false,
    },
  },
  requiredPermission: 'deal:write',
};
