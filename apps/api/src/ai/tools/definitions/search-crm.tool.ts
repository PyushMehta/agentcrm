import type { ToolDefinition } from '../../interfaces/tool-definition.interface';

/**
 * A cross-entity search — the natural-language-search entry point a
 * future CRM chat assistant would reach for when a query doesn't map
 * cleanly to one record type ("find anything related to Acme"). Broader
 * and slower than the entity-specific find_* tools by design; those stay
 * as separate tools rather than being folded into this one so a future
 * agent can pick the cheaper, more precise call when it knows the record
 * type up front.
 */
export const searchCrmTool: ToolDefinition = {
  name: 'search_crm',
  description:
    'Full-text search across contacts, companies, deals, and activities.',
  category: 'read',
  parameters: {
    query: {
      type: 'string',
      description: 'Free-text search query.',
      required: true,
    },
    limit: {
      type: 'number',
      description: 'Maximum number of results to return.',
      required: false,
    },
  },
  requiredPermission: 'crm:search',
};
