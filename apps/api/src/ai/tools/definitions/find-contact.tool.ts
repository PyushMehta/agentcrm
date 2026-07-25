import type { ToolDefinition } from '../../interfaces/tool-definition.interface';

export const findContactTool: ToolDefinition = {
  name: 'find_contact',
  description:
    'Search for a contact by name, email, or other identifying detail.',
  category: 'read',
  parameters: {
    query: {
      type: 'string',
      description: 'Contact name, email, or partial match text.',
      required: true,
    },
  },
  requiredPermission: 'contact:read',
};
