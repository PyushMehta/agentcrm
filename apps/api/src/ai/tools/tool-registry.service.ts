import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import type { ToolDefinition } from '../interfaces/tool-definition.interface';
import { ALL_TOOL_DEFINITIONS } from './definitions';

/**
 * The declarative catalog of every function the AI is allowed to call,
 * once tool calling is implemented (docs/04_ARCHITECTURE.md §7). This is
 * the single source of truth consumed both by a future Provider (as the
 * function list it offers a model) and by a future Developer Mode Tool
 * Registry UI — there is exactly one list, never a UI-side copy that can
 * drift from what the model actually has access to.
 *
 * Registers no `execute` capability (see ToolDefinition) — nothing in
 * this service, or anywhere else in Sprint 6, can run a tool.
 */
@Injectable()
export class ToolRegistryService implements OnModuleInit {
  private readonly tools = new Map<string, ToolDefinition>();

  onModuleInit(): void {
    for (const tool of ALL_TOOL_DEFINITIONS) {
      this.register(tool);
    }
  }

  register(tool: ToolDefinition): void {
    if (this.tools.has(tool.name)) {
      throw new ConflictException(
        `A tool named "${tool.name}" is already registered.`,
      );
    }
    this.tools.set(tool.name, tool);
  }

  get(name: string): ToolDefinition {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new NotFoundException(`No tool registered with name "${name}".`);
    }
    return tool;
  }

  list(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }
}
