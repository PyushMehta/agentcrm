import { Injectable, Logger } from '@nestjs/common';
import { WorkflowAction as WorkflowActionRow } from '@prisma/client';
import type {
  CreateActivityActionConfig,
  WorkflowActionResult,
} from '@agentcrm/types';
import { ActivitiesService } from '../activities/activities.service';
import { AiService } from '../ai/ai.service';
import { formatActivitiesForPrompt } from '../ai-summary/formatting/format-activities.util';
import { renderWorkflowTemplate } from './render-template.util';
import type { WorkflowEventPayload } from './interfaces/workflow-event.interface';

/**
 * Runs one Workflow's actions, in order, reusing existing Services for
 * every side effect — never a new, parallel implementation of "create an
 * activity" or "call the AI layer." `ActivitiesService` and `AiService`
 * are the only two dependencies this class has: no DealsService,
 * ContactsService, CompaniesService, or PipelinesService — every field an
 * action needs comes from `WorkflowEventPayload.entity`, already
 * assembled by the triggering business Service. See
 * `WorkflowEventEntity`'s doc comment for why, and README.md "Automation
 * Workflows §Why EventEmitter2, not a direct service call" for the module-
 * dependency reasoning this avoids.
 *
 * Per the sprint's explicit rule — "If one action fails, remaining
 * actions continue. Each action failure is logged." — `execute()` never
 * lets one action's failure stop the loop, and every non-`success`
 * outcome is both logged here and returned in the result so a caller (the
 * manual test endpoint, or just the server log for an automatic run) can
 * see exactly what happened to each action.
 */
@Injectable()
export class WorkflowActionExecutorService {
  private readonly logger = new Logger(WorkflowActionExecutorService.name);

  constructor(
    private readonly activitiesService: ActivitiesService,
    private readonly aiService: AiService,
  ) {}

  async execute(
    workflowId: string,
    actions: WorkflowActionRow[],
    payload: WorkflowEventPayload,
  ): Promise<WorkflowActionResult[]> {
    const results: WorkflowActionResult[] = [];

    for (const action of actions) {
      try {
        const result = await this.executeOne(action, payload);
        results.push(result);
        if (result.status !== 'success') {
          this.logger.warn(
            `workflow action ${result.status} workflow=${workflowId} action=${action.id} type=${action.type} message=${result.message}`,
          );
        }
      } catch (err) {
        // Defense in depth — each executeOne branch already catches what
        // it reasonably can (AI unavailable, missing entity fields).
        // This guarantees a genuinely unexpected error in one action
        // still can't stop the remaining actions from running.
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `workflow action failed unexpectedly workflow=${workflowId} action=${action.id} type=${action.type} error=${message}`,
        );
        results.push({
          actionId: action.id,
          type: action.type,
          status: 'failed',
          message: 'Unexpected error — see server logs.',
        });
      }
    }

    return results;
  }

  private executeOne(
    action: WorkflowActionRow,
    payload: WorkflowEventPayload,
  ): Promise<WorkflowActionResult> {
    switch (action.type) {
      case 'CREATE_ACTIVITY':
        return this.executeCreateActivity(action, payload);
      case 'GENERATE_AI_EMAIL':
        return this.executeGenerateEmail(action, payload);
      case 'GENERATE_AI_NEXT_ACTION':
        return this.executeGenerateNextAction(action, payload);
    }
  }

  private async executeCreateActivity(
    action: WorkflowActionRow,
    payload: WorkflowEventPayload,
  ): Promise<WorkflowActionResult> {
    const config = action.config as CreateActivityActionConfig | null;
    if (!config?.title) {
      return {
        actionId: action.id,
        type: action.type,
        status: 'failed',
        message: 'Action is missing a title.',
      };
    }

    const { entity } = payload;
    const activity = await this.activitiesService.create(
      payload.organizationId,
      payload.triggeredById,
      {
        title: renderWorkflowTemplate(config.title, entity),
        content: config.content
          ? renderWorkflowTemplate(config.content, entity)
          : undefined,
        type: config.activityType,
        // A TASK starts OPEN (something to do); every other Activity
        // type keeps ActivitiesService/Prisma's own COMPLETED default
        // (it documents something that already happened) — same
        // reasoning as the Activity model's own status default.
        status: config.activityType === 'TASK' ? 'OPEN' : undefined,
        dealId: entity.dealId,
        companyId: entity.companyId,
        contactId: entity.contactId,
      },
    );

    return {
      actionId: action.id,
      type: action.type,
      status: 'success',
      message: `Activity created (id: ${activity.id}).`,
    };
  }

  private async executeGenerateEmail(
    action: WorkflowActionRow,
    payload: WorkflowEventPayload,
  ): Promise<WorkflowActionResult> {
    const { entity } = payload;
    if (!entity.contactId) {
      return {
        actionId: action.id,
        type: action.type,
        status: 'skipped',
        message: 'No contact was associated with this event.',
      };
    }

    const recentActivity = await this.fetchRecentActivity(
      payload,
      entity.contactId,
      'contact',
    );
    // A lighter version of SalesAssistantService.buildContactEmailContext's
    // `dealContext` (up to 5 deals via a live query) — here there is at
    // most the ONE deal already on the triggering event, formatted the
    // same "- name — value, priority X" shape formatDealsForPrompt uses.
    const dealContext = entity.dealId
      ? `- ${entity.dealName ?? 'Untitled deal'} — ${entity.value ? `$${entity.value}` : 'no value set'}, priority ${entity.priority ?? 'MEDIUM'}`
      : '(none)';

    const result = await this.aiService.generateEmailDraft(
      'contact-followup-email',
      {
        contactName: entity.contactName ?? 'Unknown contact',
        jobTitle: entity.contactJobTitle ?? 'Unknown',
        companyName: entity.companyName ?? 'No company on file',
        dealContext,
        recentActivity,
      },
      { entityType: 'workflow-action', entityId: action.id },
    );

    if (result.status === 'unavailable') {
      return {
        actionId: action.id,
        type: action.type,
        status: 'failed',
        message: result.message,
      };
    }

    // The DRAFT status exists specifically for this — see
    // prisma/schema.prisma's Activity.status comment: "a future
    // AI-generated activity... lands as DRAFT and requires explicit
    // human action to move it out of that state."
    const activity = await this.activitiesService.create(
      payload.organizationId,
      payload.triggeredById,
      {
        title: `AI-drafted follow-up email for ${entity.contactName ?? 'contact'}`,
        content: `Subject: ${result.subject}\n\n${result.body}`,
        type: 'EMAIL',
        status: 'DRAFT',
        dealId: entity.dealId,
        companyId: entity.companyId,
        contactId: entity.contactId,
      },
    );

    return {
      actionId: action.id,
      type: action.type,
      status: 'success',
      message: `AI email draft saved as a DRAFT Activity (id: ${activity.id}).`,
    };
  }

  private async executeGenerateNextAction(
    action: WorkflowActionRow,
    payload: WorkflowEventPayload,
  ): Promise<WorkflowActionResult> {
    const { entity } = payload;
    if (!entity.dealId) {
      return {
        actionId: action.id,
        type: action.type,
        status: 'skipped',
        message: 'No deal was associated with this event.',
      };
    }

    const recentActivity = await this.fetchRecentActivity(
      payload,
      entity.dealId,
      'deal',
    );

    const result = await this.aiService.generateRecommendation(
      'deal-next-action',
      {
        dealName: entity.dealName ?? 'Untitled deal',
        pipelineName: entity.pipelineName ?? 'Unknown pipeline',
        stageName: entity.stageName ?? 'Unknown stage',
        status: entity.status ?? 'OPEN',
        priority: entity.priority ?? 'MEDIUM',
        value: entity.value ? `$${entity.value}` : 'not set',
        expectedCloseDate: entity.expectedCloseDate
          ? new Date(entity.expectedCloseDate).toLocaleDateString()
          : 'not set',
        companyName: entity.companyName ?? 'No company on file',
        companyIndustry: entity.companyIndustry ?? 'Unknown',
        contactName: entity.contactName ?? 'No primary contact on file',
        contactTitle: entity.contactJobTitle ?? 'Unknown',
        recentActivity,
      },
      { entityType: 'workflow-action', entityId: action.id },
    );

    if (result.status === 'unavailable') {
      return {
        actionId: action.id,
        type: action.type,
        status: 'failed',
        message: result.message,
      };
    }

    const content = [
      result.summary,
      '',
      'Reasoning:',
      ...result.reasoning.map((line) => `- ${line}`),
      '',
      'Suggested actions:',
      ...result.actions.map((line) => `- ${line}`),
    ].join('\n');

    const activity = await this.activitiesService.create(
      payload.organizationId,
      payload.triggeredById,
      {
        title: result.title,
        content,
        type: 'TASK',
        status: 'DRAFT',
        dealId: entity.dealId,
        companyId: entity.companyId,
        contactId: entity.contactId,
      },
    );

    return {
      actionId: action.id,
      type: action.type,
      status: 'success',
      message: `AI next-action suggestion saved as a DRAFT Activity (id: ${activity.id}).`,
    };
  }

  /** Best-effort — an entity id that turns out not to belong to this
   * Organization (e.g. a hand-crafted manual-test payload) degrades to
   * "no recorded activity" rather than failing the whole action, since
   * recent activity is context enrichment, not the action's actual
   * purpose. */
  private async fetchRecentActivity(
    payload: WorkflowEventPayload,
    entityId: string,
    kind: 'deal' | 'contact',
  ): Promise<string> {
    try {
      const timeline =
        kind === 'deal'
          ? await this.activitiesService.getDealTimeline(
              entityId,
              payload.organizationId,
              { page: 1, limit: 5 },
            )
          : await this.activitiesService.getContactTimeline(
              entityId,
              payload.organizationId,
              { page: 1, limit: 5 },
            );
      return formatActivitiesForPrompt(timeline.data);
    } catch {
      return '(no recorded activity)';
    }
  }
}
