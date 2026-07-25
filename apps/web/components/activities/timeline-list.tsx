'use client';

import type { Activity } from '@agentcrm/types';
import { dateGroupKey, formatDateGroupLabel } from '@/lib/format';
import { ActivityCard } from './activity-card';

/**
 * Groups an already-fetched, already-sorted (newest-`occurredAt`-first)
 * page of Activities under date headers ("Today", "Yesterday", "July 20,
 * 2026") — the sprint's "Timeline must... Group by date" requirement.
 * Pure presentational: pagination, filtering, and pinned-section handling
 * live in the page that fetches the data (see app/activities/page.tsx and
 * the embedded Contact/Company timeline sections).
 */
export function TimelineList({
  activities,
  accessToken,
  onChanged,
  showEntityLinks = true,
  emptyMessage = 'No activity yet.',
  isLoading = false,
}: {
  activities: Activity[];
  accessToken: string;
  onChanged?: () => void;
  showEntityLinks?: boolean;
  emptyMessage?: string;
  isLoading?: boolean;
}) {
  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-lg border bg-muted/40"
          />
        ))}
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </div>
    );
  }

  const groups: { key: string; label: string; items: Activity[] }[] = [];
  for (const activity of activities) {
    const key = dateGroupKey(activity.occurredAt);
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.key === key) {
      lastGroup.items.push(activity);
    } else {
      groups.push({
        key,
        label: formatDateGroupLabel(activity.occurredAt),
        items: [activity],
      });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <div key={group.key} className="flex flex-col gap-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {group.label}
          </h3>
          <div className="flex flex-col gap-2">
            {group.items.map((activity) => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                accessToken={accessToken}
                onChanged={onChanged}
                showEntityLinks={showEntityLinks}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
