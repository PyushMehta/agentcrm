import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  AiEmailDraftResponse,
  AiRecommendationResponse,
} from '@agentcrm/types';

/**
 * Shared by all five `SalesAssistantService` methods — emits
 * `AI_SALES_GENERATED` (Sprint 14's Notifications) only on a real
 * successful generation. Same "one shared function, not five copies"
 * and "never throw back into the caller" reasoning as
 * `ai-summary/notify-summary-generated.util.ts` — see that file's doc
 * comment for the full rationale, identical here.
 */
export async function notifySalesInsightGenerated(
  eventEmitter: EventEmitter2,
  organizationId: string,
  userId: string,
  entityType: string,
  entityId: string,
  kind: string,
  result: AiRecommendationResponse | AiEmailDraftResponse,
): Promise<void> {
  if (result.status !== 'ok') return;
  try {
    await eventEmitter.emitAsync('AI_SALES_GENERATED', {
      organizationId,
      userId,
      event: 'AI_SALES_GENERATED',
      entityType,
      entityId,
      context: { kind },
    });
  } catch {
    // Swallowed deliberately — see this function's doc comment.
  }
}
