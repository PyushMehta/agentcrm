import type { ToolDefinition } from '../../interfaces/tool-definition.interface';
import { findCompanyTool } from './find-company.tool';
import { findContactTool } from './find-contact.tool';
import { findDealsTool } from './find-deals.tool';
import { findActivitiesTool } from './find-activities.tool';
import { createActivityTool } from './create-activity.tool';
import { createDealTool } from './create-deal.tool';
import { updateDealTool } from './update-deal.tool';
import { searchCrmTool } from './search-crm.tool';
import { getPipelineTool } from './get-pipeline.tool';

/**
 * Every built-in tool definition, registered into ToolRegistryService at
 * module init. Purely declarative — see tool-definition.interface.ts for
 * why there is no `execute` here. Sprint 12's Tool Executor
 * (apps/api/src/agent/) is the first code that actually calls one of
 * these; adding `getPipelineTool` here is this sprint's only change to
 * the registry itself — every other tool below was already scaffolded
 * in Sprint 6.
 */
export const ALL_TOOL_DEFINITIONS: ToolDefinition[] = [
  findCompanyTool,
  findContactTool,
  findDealsTool,
  findActivitiesTool,
  createActivityTool,
  createDealTool,
  updateDealTool,
  searchCrmTool,
  getPipelineTool,
];
