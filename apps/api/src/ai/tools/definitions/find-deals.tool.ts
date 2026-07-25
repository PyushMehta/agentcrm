import type { ToolDefinition } from '../../interfaces/tool-definition.interface';

export const findDealsTool: ToolDefinition = {
  name: 'find_deals',
  description:
    'Search for deals, optionally filtered by pipeline, stage, status, or owner.',
  category: 'read',
  parameters: {
    query: {
      type: 'string',
      description: 'Deal name or partial match text.',
      required: false,
    },
    pipelineId: {
      type: 'string',
      description: 'Restrict results to a specific pipeline.',
      required: false,
    },
    status: {
      type: 'string',
      description: 'Restrict results to a specific status.',
      required: false,
      enum: ['OPEN', 'WON', 'LOST'],
    },
  },
  requiredPermission: 'deal:read',
};
