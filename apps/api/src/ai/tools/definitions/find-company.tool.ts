import type { ToolDefinition } from '../../interfaces/tool-definition.interface';

export const findCompanyTool: ToolDefinition = {
  name: 'find_company',
  description: 'Search for a company by name or other identifying detail.',
  category: 'read',
  parameters: {
    query: {
      type: 'string',
      description: 'Company name or partial match text.',
      required: true,
    },
  },
  requiredPermission: 'company:read',
};
