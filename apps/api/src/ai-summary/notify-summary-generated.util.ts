import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AiSummaryResponse } from '@agentcrm/types';

/**
 * Shared by all five `*SummaryService.summarize` methods — emits
 * `AI_SUMMARY_GENERATED` (Sprint 14's Notifications) exactly once, only
 * on a real successful generation (`status: 'ok'`), never on
 * `'unavailable'` (nothing was actually generated, so nothing to notify
 * about). Kept as one shared function instead of five copies of the
 * same try/catch — "no duplicated business logic" — and deliberately
 * NOT inside `AiService.generateSummary` itself, since that's the AI
 * architecture's shared generation path (see README.md "AI
 * architecture unchanged") and has no `userId`/notification concept of
 * its own. Never allowed to throw back into the caller — same
 * "automation/notification failures must never break a real feature"
 * rule every other `emitWorkflowEvent`-shaped method in this codebase
 * already follows.
 */
export async function notifySummaryGenerated(
  eventEmitter: EventEmitter2,
  organizationId: string,
  userId: string,
  entityType: string,
  entityId: string,
  entityLabel: string,
  result: AiSummaryResponse,
): Promise<void> {
  if (result.status !== 'ok') return;
  try {
    await eventEmitter.emitAsync('AI_SUMMARY_GENERATED', {
      organizationId,
      userId,
      event: 'AI_SUMMARY_GENERATED',
      entityType,
      entityId,
      context: { entityLabel },
    });
  } catch {
    // Swallowed deliberately — see this function's doc comment.
  }
}
