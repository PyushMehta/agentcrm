'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Pin, PinOff } from 'lucide-react';
import type { Activity } from '@agentcrm/types';
import { pinActivity, unpinActivity, ApiError } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { formatRelativeTime } from '@/lib/format';
import { ActivityIcon } from './activity-icon';
import { MarkdownContent } from './markdown-content';

const TYPE_LABELS: Record<Activity['type'], string> = {
  NOTE: 'Note',
  MEETING: 'Meeting',
  CALL: 'Call',
  EMAIL: 'Email',
  TASK: 'Task',
  SYSTEM_EVENT: 'System event',
};

/**
 * One entry in the Activities timeline — used by the global feed, the
 * embedded Contact/Company timeline, and the Pinned section (same
 * component, different data source). Card, not table row, per this
 * sprint's explicit "avoid CRUD tables, use rich timeline cards"
 * requirement.
 */
export function ActivityCard({
  activity,
  accessToken,
  onChanged,
  showEntityLinks = true,
}: {
  activity: Activity;
  accessToken: string;
  /** Called after a pin/unpin so the parent list can refetch/reorder. */
  onChanged?: () => void;
  /** Hide the linked Contact/Company chips — set false when this card is
   * already rendered inside that Contact's or Company's own timeline,
   * where repeating "Contact: this same page" is redundant. */
  showEntityLinks?: boolean;
}) {
  const [isPinning, setIsPinning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function togglePin() {
    setIsPinning(true);
    setError(null);
    try {
      if (activity.pinned) {
        await unpinActivity(accessToken, activity.id);
      } else {
        await pinActivity(accessToken, activity.id);
      }
      onChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update pin.');
    } finally {
      setIsPinning(false);
    }
  }

  return (
    <div className="flex gap-3 rounded-lg border bg-card p-4">
      <ActivityIcon type={activity.type} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={`/activities/${activity.id}`}
              className="font-medium leading-tight hover:underline"
            >
              {activity.title}
            </Link>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <Badge variant="secondary" className="text-[11px]">
                {TYPE_LABELS[activity.type]}
              </Badge>
              {activity.status === 'DRAFT' && (
                <Badge variant="outline" className="text-[11px]">
                  Draft
                </Badge>
              )}
              {activity.status === 'OPEN' && activity.type === 'TASK' && (
                <Badge variant="outline" className="text-[11px]">
                  Open
                </Badge>
              )}
              {activity.visibility === 'PRIVATE' && (
                <Badge variant="outline" className="text-[11px]">
                  Private
                </Badge>
              )}
              <span>{activity.createdBy.name}</span>
              <span aria-hidden>·</span>
              <span title={new Date(activity.occurredAt).toLocaleString()}>
                {formatRelativeTime(activity.occurredAt)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void togglePin()}
            disabled={isPinning}
            title={activity.pinned ? 'Unpin' : 'Pin'}
            className="shrink-0 rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50"
          >
            {activity.pinned ? (
              <Pin className="h-4 w-4 fill-current" strokeWidth={1.75} />
            ) : (
              <PinOff className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
        </div>

        {activity.content && (
          <MarkdownContent
            content={activity.content}
            expandable
            className="mt-2"
          />
        )}

        {showEntityLinks &&
          (activity.contact || activity.company || activity.deal) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {activity.contact && (
                <Link href={`/contacts/${activity.contact.id}`}>
                  <Badge variant="outline" className="hover:bg-secondary">
                    {activity.contact.firstName} {activity.contact.lastName}
                  </Badge>
                </Link>
              )}
              {activity.company && (
                <Link href={`/companies/${activity.company.id}`}>
                  <Badge variant="outline" className="hover:bg-secondary">
                    {activity.company.name}
                  </Badge>
                </Link>
              )}
              {activity.deal && (
                <Link href={`/deals/${activity.deal.id}`}>
                  <Badge variant="outline" className="hover:bg-secondary">
                    {activity.deal.name}
                  </Badge>
                </Link>
              )}
            </div>
          )}

        {activity.mentions.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Mentioned: {activity.mentions.map((m) => m.name).join(', ')}
          </p>
        )}

        {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
    </div>
  );
}
