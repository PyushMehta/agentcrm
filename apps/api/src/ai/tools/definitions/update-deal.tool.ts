import type { ToolDefinition } from '../../interfaces/tool-definition.interface';

export const updateDealTool: ToolDefinition = {
  name: 'update_deal',
  description:
    "Update an existing deal's fields, or move it to a different stage.",
  category: 'write',
  parameters: {
    dealId: { type: 'string', description: 'Deal to update.', required: true },
    stageId: {
      type: 'string',
      description: 'Move the deal to this stage within its current pipeline.',
      required: false,
    },
    value: { type: 'number', description: 'New deal value.', required: false },
    priority: {
      type: 'string',
      description: 'New priority.',
      required: false,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
    },
  },
  requiredPermission: 'deal:write',
};
