import { Injectable } from '@nestjs/common';
import type { RagConfidenceLevel } from '@agentcrm/types';
import { AiService } from '../ai/ai.service';
import { ToolRegistryService } from '../ai/tools/tool-registry.service';
import { formatToolsForPrompt } from './formatting/format-tools-for-prompt.util';

export interface ToolDispatchOk {
  status: 'ok';
  tool: string | null;
  arguments: Record<string, unknown>;
  confidence: RagConfidenceLevel;
}
export interface ToolDispatchUnavailable {
  status: 'unavailable';
  message: string;
}
export type ToolDispatchResult = ToolDispatchOk | ToolDispatchUnavailable;

/**
 * Asks the model, via `AiService.generateToolDecision`, whether ONE
 * registered tool should be called for a given message — nothing more.
 * Never executes anything itself, never touches a business Service —
 * `AgentService` is the only caller, and it decides what to do with the
 * decision (fall back to normal chat, execute a read tool, or ask for
 * write-tool confirmation).
 */
@Injectable()
export class ToolDispatcherService {
  constructor(
    private readonly aiService: AiService,
    private readonly toolRegistry: ToolRegistryService,
  ) {}

  async decide(message: string, entityId: string): Promise<ToolDispatchResult> {
    const tools = formatToolsForPrompt(this.toolRegistry.list());

    const generation = await this.aiService.generateToolDecision(
      'tool-decision',
      { tools, query: message },
      { entityType: 'agent', entityId },
    );

    if (generation.status === 'unavailable') {
      return { status: 'unavailable', message: generation.message };
    }

    return {
      status: 'ok',
      tool: generation.tool,
      arguments: generation.arguments,
      confidence: generation.confidence,
    };
  }
}
