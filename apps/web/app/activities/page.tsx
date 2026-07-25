'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Activity, OrganizationMember } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listActivities,
  listOrganizationMembers,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { TimelineList } from '@/components/activities/timeline-list';
import { ActivityCard } from '@/components/activities/activity-card';
import {
  TimelineFilters,
  type TimelineFiltersState,
} from '@/components/activities/timeline-filters';
import { PaginationControls } from '@/components/pagination-controls';

const LIMIT = 20;

const EMPTY_FILTERS: TimelineFiltersState = {
  search: '',
  type: '',
  createdById: '',
  occurredFrom: '',
  occurredTo: '',
  pinnedOnly: false,
};

export default function ActivitiesFeedPage() {
  const { session } = useAuth();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [meta, setMeta] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [pinnedActivities, setPinnedActivities] = useState<Activity[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [filters, setFilters] = useState<TimelineFiltersState>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    listOrganizationMembers(session.accessToken)
      .then(setMembers)
      .catch(() => undefined);
  }, [session]);

  // Main, filtered, paginated feed.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      setError(null);
      try {
        const result = await listActivities(accessToken, {
          page,
          limit: LIMIT,
          search: filters.search || undefined,
          type: (filters.type || undefined) as Activity['type'] | undefined,
          createdById: filters.createdById || undefined,
          occurredFrom: filters.occurredFrom
            ? new Date(filters.occurredFrom).toISOString()
            : undefined,
          occurredTo: filters.occurredTo
            ? new Date(filters.occurredTo).toISOString()
            : undefined,
          pinned: filters.pinnedOnly || undefined,
          sortBy: 'occurredAt',
          sortOrder: 'desc',
        });
        if (cancelled) return;
        setActivities(result.data);
        setMeta(result.meta);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : 'Failed to load activities.',
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session, page, filters, reloadToken]);

  // A standing "Pinned" shelf — org-wide, independent of the main feed's
  // filters/pagination — so pinned items stay visible even while filtering
  // or paging through the rest of the timeline. Hidden while "Pinned
  // only" is active in the filter bar to avoid showing the same items
  // twice.
  useEffect(() => {
    if (!session || filters.pinnedOnly) return;
    let cancelled = false;
    listActivities(session.accessToken, {
      pinned: true,
      limit: 20,
      sortBy: 'occurredAt',
      sortOrder: 'desc',
    })
      .then((result) => {
        if (!cancelled) setPinnedActivities(result.data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [session, filters.pinnedOnly, reloadToken]);

  function handleFilterChange(patch: Partial<TimelineFiltersState>) {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Activities</h1>
            <p className="text-sm text-muted-foreground">
              Notes, meetings, calls, emails, and tasks across your
              Organization.
            </p>
          </div>
          <Link href="/activities/new">
            <Button>Log activity</Button>
          </Link>
        </div>

        <TimelineFilters
          filters={filters}
          onChange={handleFilterChange}
          members={members}
        />

        {error && <p className="text-sm text-destructive">{error}</p>}

        {pinnedActivities.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pinned
            </h2>
            <div className="flex flex-col gap-2">
              {pinnedActivities.map((activity) => (
                <ActivityCard
                  key={activity.id}
                  activity={activity}
                  accessToken={session?.accessToken ?? ''}
                  onChanged={() => setReloadToken((t) => t + 1)}
                />
              ))}
            </div>
          </section>
        )}

        <TimelineList
          activities={activities}
          accessToken={session?.accessToken ?? ''}
          onChanged={() => setReloadToken((t) => t + 1)}
          isLoading={isLoading}
          emptyMessage="No activity yet. Log a note, call, or meeting to get started."
        />

        <PaginationControls meta={meta} onPageChange={setPage} />
      </div>
    </AppShell>
  );
}
