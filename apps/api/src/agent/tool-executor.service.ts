import { Injectable, Logger } from '@nestjs/common';
import type { ToolExecutionResult } from '@agentcrm/types';
import { ContactsService } from '../contacts/contacts.service';
import { CompaniesService } from '../companies/companies.service';
import { DealsService } from '../deals/deals.service';
import { ActivitiesService } from '../activities/activities.service';
import { PipelinesService } from '../pipelines/pipelines.service';
import type { ValidatedToolArguments } from './interfaces/validated-tool-call.interface';

const SEARCH_LIMIT = 5;

/**
 * Runs one validated tool call by calling the exact same business
 * Service a human-triggered request would call — never a private,
 * unaudited path to the database. This is a dispatch table, not
 * business logic: every branch below is a one- or two-line call into
 * `ContactsService`/`CompaniesService`/`DealsService`/
 * `ActivitiesService`/`PipelinesService`, each of which already owns
 * its own validation, entity-existence checks, and Organization
 * scoping. If a tool name reaches this class that isn't handled below,
 * that's a registry/executor drift bug — see the `default` branch.
 *
 * Never throws past its own boundary for an expected business failure
 * (a foreign/nonexistent entity, a duplicate-name conflict, etc.) —
 * every branch is wrapped by `execute()`'s own try/catch, converting
 * any thrown exception into `{success: false, error}` so a tool
 * failure degrades into a normal AI-generated explanation instead of a
 * 500 (see the sprint's "Tool failure → Graceful response. Never HTTP
 * 500." rule).
 */
@Injectable()
export class ToolExecutorService {
  private readonly logger = new Logger(ToolExecutorService.name);

  constructor(
    private readonly contactsService: ContactsService,
    private readonly companiesService: CompaniesService,
    private readonly dealsService: DealsService,
    private readonly activitiesService: ActivitiesService,
    private readonly pipelinesService: PipelinesService,
  ) {}

  async execute(
    toolName: string,
    args: ValidatedToolArguments,
    organizationId: string,
    userId: string,
  ): Promise<ToolExecutionResult> {
    try {
      const data = await this.dispatch(toolName, args, organizationId, userId);
      return { success: true, data };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `tool execution failed tool=${toolName} organization=${organizationId} error=${message}`,
      );
      return { success: false, error: message };
    }
  }

  private async dispatch(
    toolName: string,
    args: ValidatedToolArguments,
    organizationId: string,
    userId: string,
  ): Promise<unknown> {
    switch (toolName) {
      case 'find_contact': {
        const result = await this.contactsService.findAll(organizationId, {
          page: 1,
          limit: SEARCH_LIMIT,
          search: String(args.query ?? ''),
          sortBy: 'createdAt',
          sortOrder: 'desc',
        });
        return {
          contacts: result.data.map((c) => ({
            id: c.id,
            name: `${c.firstName} ${c.lastName}`,
            email: c.email,
            jobTitle: c.jobTitle,
            companyName: c.company?.name ?? null,
          })),
        };
      }

      case 'find_company': {
        const result = await this.companiesService.findAll(organizationId, {
          page: 1,
          limit: SEARCH_LIMIT,
          search: String(args.query ?? ''),
          sortBy: 'createdAt',
          sortOrder: 'desc',
        });
        return {
          companies: result.data.map((c) => ({
            id: c.id,
            name: c.name,
            domain: c.domain,
            industry: c.industry,
          })),
        };
      }

      case 'find_deals': {
        const result = await this.dealsService.findAll(organizationId, {
          page: 1,
          limit: SEARCH_LIMIT,
          search: typeof args.query === 'string' ? args.query : undefined,
          pipelineId:
            typeof args.pipelineId === 'string' ? args.pipelineId : undefined,
          status:
            typeof args.status === 'string'
              ? (args.status as 'OPEN' | 'WON' | 'LOST')
              : undefined,
          sortBy: 'createdAt',
          sortOrder: 'desc',
        });
        return {
          deals: result.data.map((d) => ({
            id: d.id,
            name: d.name,
            status: d.status,
            priority: d.priority,
            value: d.value,
            stageId: d.stageId,
            pipelineId: d.pipelineId,
          })),
        };
      }

      case 'find_activities': {
        const limit =
          typeof args.limit === 'number'
            ? Math.min(Math.max(Math.round(args.limit), 1), 20)
            : SEARCH_LIMIT;
        const result = await this.activitiesService.findAll(organizationId, {
          page: 1,
          limit,
          contactId:
            typeof args.contactId === 'string' ? args.contactId : undefined,
          companyId:
            typeof args.companyId === 'string' ? args.companyId : undefined,
          dealId: typeof args.dealId === 'string' ? args.dealId : undefined,
          sortBy: 'occurredAt',
          sortOrder: 'desc',
        });
        return {
          activities: result.data.map((a) => ({
            id: a.id,
            type: a.type,
            title: a.title,
            occurredAt: a.occurredAt,
          })),
        };
      }

      case 'search_crm': {
        const query = String(args.query ?? '');
        const limit =
          typeof args.limit === 'number'
            ? Math.min(Math.max(Math.round(args.limit), 1), 10)
            : SEARCH_LIMIT;
        const [contacts, companies, deals] = await Promise.all([
          this.contactsService.findAll(organizationId, {
            page: 1,
            limit,
            search: query,
            sortBy: 'createdAt',
            sortOrder: 'desc',
          }),
          this.companiesService.findAll(organizationId, {
            page: 1,
            limit,
            search: query,
            sortBy: 'createdAt',
            sortOrder: 'desc',
          }),
          this.dealsService.findAll(organizationId, {
            page: 1,
            limit,
            search: query,
            sortBy: 'createdAt',
            sortOrder: 'desc',
          }),
        ]);
        return {
          contacts: contacts.data.map((c) => ({
            id: c.id,
            name: `${c.firstName} ${c.lastName}`,
          })),
          companies: companies.data.map((c) => ({ id: c.id, name: c.name })),
          deals: deals.data.map((d) => ({
            id: d.id,
            name: d.name,
            status: d.status,
          })),
        };
      }

      case 'get_pipeline': {
        const pipeline =
          typeof args.pipelineId === 'string'
            ? await this.pipelinesService.findOne(
                args.pipelineId,
                organizationId,
              )
            : (
                await this.pipelinesService.findAll(organizationId, {
                  page: 1,
                  limit: 1,
                  search: typeof args.name === 'string' ? args.name : undefined,
                  sortBy: 'createdAt',
                  sortOrder: 'desc',
                })
              ).data[0];
        if (!pipeline) {
          throw new Error('No matching pipeline was found.');
        }
        // PipelineResponseDto (Sprint 5) is used for both list rows and
        // single-record fetches — unlike Document's Summary/Detail
        // split, it always carries `stages`, so no second fetch is
        // needed here regardless of which branch above produced it.
        return {
          pipeline: {
            id: pipeline.id,
            name: pipeline.name,
            stages: pipeline.stages.map((s) => ({
              id: s.id,
              name: s.name,
              order: s.order,
              isWon: s.isWon,
              isLost: s.isLost,
            })),
          },
        };
      }

      case 'create_activity': {
        const activity = await this.activitiesService.create(
          organizationId,
          userId,
          {
            type: String(args.type) as
              'NOTE' | 'CALL' | 'EMAIL' | 'MEETING' | 'TASK',
            title: String(args.title),
            content: typeof args.body === 'string' ? args.body : undefined,
            contactId:
              typeof args.contactId === 'string' ? args.contactId : undefined,
            companyId:
              typeof args.companyId === 'string' ? args.companyId : undefined,
            dealId: typeof args.dealId === 'string' ? args.dealId : undefined,
          },
        );
        return {
          activity: {
            id: activity.id,
            title: activity.title,
            type: activity.type,
          },
        };
      }

      case 'create_deal': {
        const deal = await this.dealsService.create(organizationId, userId, {
          name: String(args.name),
          pipelineId: String(args.pipelineId),
          stageId: String(args.stageId),
          companyId:
            typeof args.companyId === 'string' ? args.companyId : undefined,
          primaryContactId:
            typeof args.primaryContactId === 'string'
              ? args.primaryContactId
              : undefined,
          value: typeof args.value === 'number' ? args.value : undefined,
        });
        return {
          deal: {
            id: deal.id,
            name: deal.name,
            status: deal.status,
            stageId: deal.stageId,
          },
        };
      }

      case 'update_deal': {
        const deal =
          typeof args.stageId === 'string'
            ? await this.dealsService.move(
                String(args.dealId),
                organizationId,
                userId,
                {
                  stageId: args.stageId,
                },
              )
            : await this.dealsService.update(
                String(args.dealId),
                organizationId,
                userId,
                {
                  value:
                    typeof args.value === 'number' ? args.value : undefined,
                  priority:
                    typeof args.priority === 'string'
                      ? (args.priority as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT')
                      : undefined,
                },
              );
        return {
          deal: {
            id: deal.id,
            name: deal.name,
            status: deal.status,
            stageId: deal.stageId,
            value: deal.value,
            priority: deal.priority,
          },
        };
      }

      default:
        throw new Error(`Tool "${toolName}" has no executor implementation.`);
    }
  }
}
