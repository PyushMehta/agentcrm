import { Injectable } from '@nestjs/common';
import type { AIProviderMessage } from '../interfaces/ai-provider.interface';
import type { PromptTemplate } from './interfaces/prompt-template.interface';

const PLACEHOLDER_PATTERN = /\{\{\s*(\w+)\s*\}\}/g;

/**
 * Renders a PromptTemplate + variables into the normalized message array
 * an AIProvider expects. Separated from PromptRegistryService on purpose:
 * the registry owns *storage and lookup* of templates, the builder owns
 * *rendering* — a future change to how interpolation works (e.g.
 * conditional sections, a real templating engine) touches only this
 * file, not how templates are registered or found.
 */
@Injectable()
export class PromptBuilderService {
  build(
    template: PromptTemplate,
    variables: Record<string, string>,
  ): AIProviderMessage[] {
    const missing = template.requiredVariables.filter(
      (key) => !(key in variables),
    );
    if (missing.length > 0) {
      throw new Error(
        `Cannot build prompt "${template.id}": missing required variable(s) ${missing.join(', ')}.`,
      );
    }

    const rendered = template.userPromptTemplate.replace(
      PLACEHOLDER_PATTERN,
      (_match, name: string) => variables[name] ?? '',
    );

    return [
      { role: 'system', content: template.systemPrompt },
      { role: 'user', content: rendered },
    ];
  }
}
