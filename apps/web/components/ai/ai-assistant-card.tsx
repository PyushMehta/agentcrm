'use client';

import {
  useCallback,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface StatusResponse {
  status: 'ok' | 'unavailable';
}

/**
 * The one reusable card for every AI Sales Assistant feature (Sprint 8:
 * Next Best Action, Sales Coaching, Risk Analysis, Follow-up Suggestion,
 * Draft Follow-up Email) — generic over the result shape via `T` and a
 * `renderResult` render-prop, since those five features return two
 * different structured shapes (title/summary/reasoning/actions vs.
 * subject/body). One component, one place to fix a bug or restyle a
 * state, matching the sprint's "reuse for every feature" requirement —
 * same reasoning as `AiSummaryCard` (Sprint 7), which this deliberately
 * does not modify or replace: that one auto-fetches a single passive
 * summary per page; this one is click-to-generate (see below) because
 * up to four of these can appear on one Deal page at once.
 *
 * **Click-to-generate, not fetch-on-mount.** `AiSummaryCard` fetches
 * immediately because at most one appears per page. Here, a Deal's
 * details page embeds four of these side by side — auto-firing four
 * concurrent generations against a single local CPU-bound model
 * (~15-30s each, and Ollama serializes them rather than running them in
 * parallel) would mean up to two minutes of unrequested background load
 * every time anyone opens a deal, for content the rep may not even look
 * at. Starting idle and generating only on an explicit click is the
 * "Limit context... Performance" instruction applied to *when* work
 * happens, not just how much context goes into it.
 */
export function AiAssistantCard<T extends StatusResponse>({
  accessToken,
  entityId,
  title,
  icon: Icon = Sparkles,
  fetchResult,
  renderResult,
}: {
  accessToken: string;
  entityId: string;
  title: string;
  icon?: ComponentType<{ className?: string }>;
  fetchResult: (accessToken: string, id: string) => Promise<T>;
  renderResult: (result: Extract<T, { status: 'ok' }>) => ReactNode;
}) {
  const [state, setState] = useState<'idle' | 'loading'>('idle');
  const [result, setResult] = useState<T | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const response = await fetchResult(accessToken, entityId);
      setResult(response);
    } catch (err) {
      setResult({
        status: 'unavailable',
        message:
          err instanceof ApiError ? err.message : 'AI response unavailable.',
      } as unknown as T);
    } finally {
      setState('idle');
    }
  }, [accessToken, entityId, fetchResult]);

  const hasRun = result !== null;

  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="h-4 w-4 text-primary" />
          {title}
        </CardTitle>
        {hasRun && state === 'idle' && (
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => void load()}
            title="Regenerate"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {!hasRun && state === 'idle' && (
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Generate
          </Button>
        )}

        {state === 'loading' && <AiAssistantSkeleton />}

        {hasRun && state === 'idle' && result.status === 'unavailable' && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground">
              {'message' in result && typeof result.message === 'string'
                ? result.message
                : 'AI response unavailable.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        )}

        {hasRun && state === 'idle' && result.status === 'ok' && (
          <div className="flex animate-in fade-in flex-col gap-4 duration-300">
            {renderResult(result as Extract<T, { status: 'ok' }>)}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AiAssistantSkeleton() {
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
    </div>
  );
}

export function BulletList({
  label,
  items,
  tone,
}: {
  label: string;
  items: string[];
  tone?: 'risk';
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className={
          tone === 'risk'
            ? 'text-xs font-medium text-destructive'
            : 'text-xs font-medium text-muted-foreground'
        }
      >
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
