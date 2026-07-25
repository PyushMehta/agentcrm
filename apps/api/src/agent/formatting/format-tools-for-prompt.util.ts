import type { ToolDefinition } from '../../ai/interfaces/tool-definition.interface';

/**
 * Renders the Tool Registry's contents for the `{{tools}}` prompt
 * variable — name, description, and each parameter's type/required-ness/
 * enum, in a plain, model-readable list. Pulled straight from
 * `ToolRegistryService.list()`, never hand-maintained — see
 * `tool-registry.service.ts`'s doc comment for why there is exactly one
 * list.
 */
export function formatToolsForPrompt(tools: ToolDefinition[]): string {
  return tools
    .map((tool) => {
      const params = Object.entries(tool.parameters)
        .map(([name, schema]) => {
          const required = schema.required ? 'required' : 'optional';
          const enumPart = schema.enum
            ? `, one of: ${schema.enum.join('/')}`
            : '';
          return `    - ${name} (${schema.type}, ${required}${enumPart}): ${schema.description}`;
        })
        .join('\n');
      return `- ${tool.name}: ${tool.description}\n${params || '    (no parameters)'}`;
    })
    .join('\n');
}
