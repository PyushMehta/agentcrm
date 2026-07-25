import type { ToolDefinition } from '../../interfaces/tool-definition.interface';

export const findActivitiesTool: ToolDefinition = {
  name: 'find_activities',
  description: 'List recent activities for a given contact, company, or deal.',
  category: 'read',
  parameters: {
    contactId: {
      type: 'string',
      description: 'Restrict results to this contact.',
      required: false,
    },
    companyId: {
      type: 'string',
      description: 'Restrict results to this company.',
      required: false,
    },
    dealId: {
      type: 'string',
      description: 'Restrict results to this deal.',
      required: false,
    },
    limit: {
      type: 'number',
      description: 'Maximum number of activities to return.',
      required: false,
    },
  },
  requiredPermission: 'activity:read',
};
