import type { AiRecommendationSuccess } from '@agentcrm/types';
import { BulletList } from './ai-assistant-card';

/**
 * Shared `renderResult` body for all four Sprint 8 recommendation
 * endpoints (Next Best Action, Sales Coaching, Risk Analysis, Follow-up
 * Suggestion) — they share this exact result shape
 * (title/summary/reasoning/actions), so one renderer, passed into four
 * `AiAssistantCard` instances, is the whole difference between them on
 * the frontend (that, and which `fetchResult` function each one is
 * given).
 */
export function RecommendationContent({
  result,
}: {
  result: AiRecommendationSuccess;
}) {
  return (
    <>
      <div>
        <p className="text-sm font-medium">{result.title}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {result.summary}
        </p>
      </div>
      <BulletList label="Reasoning" items={result.reasoning} />
      <BulletList label="Actions" items={result.actions} />
      <p className="text-xs text-muted-foreground">
        Generated {new Date(result.generatedAt).toLocaleString()} ·{' '}
        {result.model}
      </p>
    </>
  );
}
