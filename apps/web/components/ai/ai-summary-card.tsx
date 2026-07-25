'use client';

import { useCallback, useEffect, useState, type ComponentType } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Lightbulb,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { AiSummaryResponse } from '@agentcrm/types';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/**
 * The one AI panel every detail page embeds (Contact/Company/Deal/
 * Pipeline/Activity — Sprint 7). Generic over which entity it's
 * summarizing via `fetchSummary`, so this file is the only place the
 * loading/error/success UI is defined — five near-identical components
 * would have meant five places to fix a bug or restyle a state.
 *
 * Fetches on mount (matching `EntityTimeline`'s established pattern —
 * see Sprint 4) and never throws past itself: `GET /ai/summaries/*`
 * always resolves 200 with `{status: 'ok' | 'unavailable'}` (see
 * AiService.generateSummary's "AI failures must never break the CRM"
 * comment), and a genuine network/auth/404 failure is caught locally
 * and rendered as the same "unavailable + retry" state — the user never
 * sees a raw error, per the sprint's error-handling requirement.
 */
export function AiSummaryCard({
  accessToken,
  entityId,
  fetchSummary,
}: {
  accessToken: string;
  entityId: string;
  fetchSummary: (accessToken: string, id: string) => Promise<AiSummaryResponse>;
}) {
  const [result, setResult] = useState<AiSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetchSummary(accessToken, entityId);
      setResult(response);
    } catch (err) {
      setResult({
        status: 'unavailable',
        message:
          err instanceof ApiError ? err.message : 'AI summary unavailable.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, entityId, fetchSummary]);

  useEffect(() => {
    async function run() {
      await load();
    }
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityId]);

  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-primary" />
          AI Summary
        </CardTitle>
        {!isLoading && (
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => void load()}
            title="Regenerate summary"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {isLoading && <AiSummarySkeleton />}

        {!isLoading && result?.status === 'unavailable' && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground">
              AI summary unavailable.
            </p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        )}

        {!isLoading && result?.status === 'ok' && (
          <div className="flex animate-in fade-in flex-col gap-4 duration-300">
            <p className="text-sm leading-relaxed">{result.summary}</p>
            <SummarySection
              icon={Lightbulb}
              label="Highlights"
              items={result.highlights}
            />
            <SummarySection
              icon={AlertTriangle}
              label="Risks"
              items={result.risks}
              tone="risk"
            />
            <SummarySection
              icon={ArrowRight}
              label="Next actions"
              items={result.recommendations}
            />
            <p className="text-xs text-muted-foreground">
              Generated {new Date(result.generatedAt).toLocaleString()} ·{' '}
              {result.model}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SummarySection({
  icon: Icon,
  label,
  items,
  tone,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  items: string[];
  tone?: 'risk';
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon
          className={cn('h-3.5 w-3.5', tone === 'risk' && 'text-destructive')}
        />
        {label}
      </div>
      <ul className="flex flex-col gap-1">
        {items.map((item, index) => (
          <li key={index} className="relative pl-4 text-sm leading-snug">
            <span className="absolute left-0 text-muted-foreground">·</span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AiSummarySkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-4">
      <div className="space-y-2">
        <div className="h-3.5 w-full rounded bg-muted" />
        <div className="h-3.5 w-5/6 rounded bg-muted" />
        <div className="h-3.5 w-2/3 rounded bg-muted" />
      </div>
      <div className="space-y-1.5">
        <div className="h-3 w-20 rounded bg-muted" />
        <div className="h-3 w-full rounded bg-muted" />
        <div className="h-3 w-4/5 rounded bg-muted" />
      </div>
      <div className="space-y-1.5">
        <div className="h-3 w-14 rounded bg-muted" />
        <div className="h-3 w-3/4 rounded bg-muted" />
      </div>
    </div>
  );
}
