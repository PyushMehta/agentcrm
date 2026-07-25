'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Activity, PaginatedResult } from '@agentcrm/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TimelineList } from './timeline-list';

/**
 * The Contact/Company-scoped Timeline section embedded on their details
 * pages (GET /contacts/:id/timeline, GET /companies/:id/timeline) — the
 * concrete reason those two endpoints exist. A simpler sibling of the
 * global Activities Feed page: no filter bar or separate Pinned shelf
 * (the entity's own timeline is already narrow), just a date-grouped
 * feed plus a "load more" affordance and a quick action to log a new
 * Activity pre-scoped to this record.
 */
export function EntityTimeline({
  accessToken,
  fetchTimeline,
  logActivityHref,
}: {
  accessToken: string;
  fetchTimeline: (page: number) => Promise<PaginatedResult<Activity>>;
  logActivityHref: string;
}) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setIsLoading(true);
      try {
        const result = await fetchTimeline(page);
        if (cancelled) return;
        setActivities((prev) =>
          page === 1 ? result.data : [...prev, ...result.data],
        );
        setHasNextPage(result.meta.hasNextPage);
        setTotal(result.meta.total);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, reloadToken]);

  function handleChanged() {
    setPage(1);
    setReloadToken((t) => t + 1);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">
          Timeline{' '}
          {total > 0 && (
            <span className="text-muted-foreground">({total})</span>
          )}
        </CardTitle>
        <Link href={logActivityHref}>
          <Button variant="outline" size="sm">
            Log activity
          </Button>
        </Link>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <TimelineList
          activities={activities}
          accessToken={accessToken}
          onChanged={handleChanged}
          showEntityLinks={false}
          isLoading={isLoading && page === 1}
          emptyMessage="No activity logged yet."
        />
        {hasNextPage && (
          <div>
            <Button
              variant="outline"
              size="sm"
              disabled={isLoading}
              onClick={() => setPage((p) => p + 1)}
            >
              {isLoading ? 'Loading…' : 'Load more'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
