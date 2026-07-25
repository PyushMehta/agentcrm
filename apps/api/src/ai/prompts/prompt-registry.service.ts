import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import type { PromptTemplate } from './interfaces/prompt-template.interface';
import { ALL_PROMPT_TEMPLATES } from './templates';

/**
 * The single source of truth for every prompt template in the system —
 * "do not hardcode prompts inside services" (Sprint 6 brief) is enforced
 * by this being the only place a template's text is allowed to live.
 * A future feature Service asks the registry for a template by id and
 * hands it to PromptBuilderService; it never constructs prompt text
 * itself.
 */
@Injectable()
export class PromptRegistryService implements OnModuleInit {
  private readonly templates = new Map<string, PromptTemplate>();

  onModuleInit(): void {
    for (const template of ALL_PROMPT_TEMPLATES) {
      this.register(template);
    }
  }

  register(template: PromptTemplate): void {
    this.templates.set(template.id, template);
  }

  get(id: string): PromptTemplate {
    const template = this.templates.get(id);
    if (!template) {
      throw new NotFoundException(
        `No prompt template registered with id "${id}".`,
      );
    }
    return template;
  }

  list(): PromptTemplate[] {
    return Array.from(this.templates.values());
  }
}
