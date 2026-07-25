'use client';

import { useState, type FormEvent } from 'react';
import { Search, Sparkles } from 'lucide-react';
import type { AiRagAnswerResponse, RagConfidenceLevel } from '@agentcrm/types';
import { ragQuery, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const CONFIDENCE_STYLES: Record<RagConfidenceLevel, string> = {
  high: 'border-emerald-500/50 text-emerald-700 dark:text-emerald-400',
  medium: 'border-amber-500/50 text-amber-700 dark:text-amber-400',
  low: 'border-muted-foreground/30 text-muted-foreground',
};

/**
 * The one RAG query UI, reused both as the Knowledge Base page's primary
 * feature and (via `compact`) as a smaller panel embedded on a detail
 * page (see Company Details). Same "click-to-generate" reasoning as
 * `AiAssistantCard` (Sprint 8) — a query only fires when the user
 * actually asks something, never on mount, since every query is a real
 * embedding call plus (unless retrieval finds nothing) a full local
 * generation.
 *
 * `documentIds` narrows retrieval to specific documents — unused by the
 * Knowledge Base page (searches the whole Organization) but available
 * for a future page that wants to scope a question to one document.
 */
export function AiRagPanel({
  accessToken,
  documentIds,
  compact,
}: {
  accessToken: string;
  documentIds?: string[];
  compact?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<AiRagAnswerResponse | null>(null);

  async function handleAsk(event: FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || isLoading) return;
    setIsLoading(true);
    try {
      const response = await ragQuery(accessToken, {
        query: trimmed,
        documentIds,
      });
      setResult(response);
    } catch (err) {
      setResult({
        status: 'unavailable',
        message:
          err instanceof ApiError ? err.message : 'AI answer unavailable.',
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-primary" />
          Ask the Knowledge Base
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={(e) => void handleAsk(e)} className="flex gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask a question about your uploaded documents…"
            disabled={isLoading}
            className="flex-1"
          />
          <Button type="submit" disabled={isLoading || !query.trim()}>
            <Search className="mr-1.5 h-3.5 w-3.5" />
            Ask
          </Button>
        </form>

        {isLoading && <AiRagPanelSkeleton />}

        {!isLoading && result?.status === 'unavailable' && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground">{result.message}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => void handleAsk(e)}
            >
              Retry
            </Button>
          </div>
        )}

        {!isLoading && result?.status === 'ok' && (
          <div
            className={
              compact
                ? 'flex flex-col gap-3'
                : 'flex animate-in fade-in flex-col gap-3 duration-300'
            }
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm leading-relaxed">{result.answer}</p>
              <Badge
                variant="outline"
                className={`shrink-0 ${CONFIDENCE_STYLES[result.confidence]}`}
              >
                {result.confidence} confidence
              </Badge>
            </div>

            {result.sources.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Sources
                </p>
                {result.sources.map((source) => (
                  <div
                    key={`${source.documentId}-${source.chunkPreview.slice(0, 20)}`}
                    className="rounded-md border p-2 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-medium">{source.title}</span>
                      <span className="shrink-0 text-muted-foreground">
                        score {source.score.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      {source.chunkPreview}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AiRagPanelSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-2">
      <div className="h-3.5 w-full rounded bg-muted" />
      <div className="h-3.5 w-4/5 rounded bg-muted" />
      <div className="h-3.5 w-2/3 rounded bg-muted" />
    </div>
  );
}
