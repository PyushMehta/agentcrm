import type { ToolDefinition } from '../../interfaces/tool-definition.interface';
import { findCompanyTool } from './find-company.tool';
import { findContactTool } from './find-contact.tool';
import { findDealsTool } from './find-deals.tool';
import { findActivitiesTool } from './find-activities.tool';
import { createActivityTool } from './create-activity.tool';
import { createDealTool } from './create-deal.tool';
import { updateDealTool } from './update-deal.tool';
import { searchCrmTool } from './search-crm.tool';

/**
 * Every built-in tool definition, registered into ToolRegistryService at
 * module init. Purely declarative — see tool-definition.interface.ts for
 * why there is no `execute` here.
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
];
