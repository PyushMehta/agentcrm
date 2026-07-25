'use client';

import type { OrganizationMember } from '@agentcrm/types';
import { ACTIVITY_TYPES } from '@agentcrm/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const ALL = '__all__';

const TYPE_LABELS: Record<(typeof ACTIVITY_TYPES)[number], string> = {
  NOTE: 'Note',
  MEETING: 'Meeting',
  CALL: 'Call',
  EMAIL: 'Email',
  TASK: 'Task',
  SYSTEM_EVENT: 'System event',
};

export interface TimelineFiltersState {
  search: string;
  type: string;
  createdById: string;
  occurredFrom: string;
  occurredTo: string;
  pinnedOnly: boolean;
}

/**
 * The Timeline Filters bar for the global Activities Feed — Activity
 * Type, User, Date Range, and Pinned, per the sprint's explicit Timeline
 * filtering requirements, plus a search box matching the pattern already
 * established on the Contacts/Companies list pages.
 */
export function TimelineFilters({
  filters,
  onChange,
  members,
}: {
  filters: TimelineFiltersState;
  onChange: (patch: Partial<TimelineFiltersState>) => void;
  members: OrganizationMember[];
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1.5">
        <label className="text-xs text-muted-foreground">Search</label>
        <Input
          placeholder="Title, content, creator, contact, company…"
          value={filters.search}
          onChange={(e) => onChange({ search: e.target.value })}
          className="w-64"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs text-muted-foreground">Type</label>
        <Select
          items={{
            [ALL]: 'All types',
            ...Object.fromEntries(
              ACTIVITY_TYPES.map((t) => [t, TYPE_LABELS[t]]),
            ),
          }}
          value={filters.type || ALL}
          onValueChange={(v) =>
            onChange({ type: v === ALL || v === null ? '' : v })
          }
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {ACTIVITY_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs text-muted-foreground">User</label>
        <Select
          items={{
            [ALL]: 'All users',
            ...Object.fromEntries(members.map((m) => [m.id, m.name])),
          }}
          value={filters.createdById || ALL}
          onValueChange={(v) =>
            onChange({ createdById: v === ALL || v === null ? '' : v })
          }
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="All users" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All users</SelectItem>
            {members.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs text-muted-foreground">From</label>
        <Input
          type="date"
          value={filters.occurredFrom}
          onChange={(e) => onChange({ occurredFrom: e.target.value })}
          className="w-36"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs text-muted-foreground">To</label>
        <Input
          type="date"
          value={filters.occurredTo}
          onChange={(e) => onChange({ occurredTo: e.target.value })}
          className="w-36"
        />
      </div>

      <Button
        type="button"
        variant={filters.pinnedOnly ? 'default' : 'outline'}
        onClick={() => onChange({ pinnedOnly: !filters.pinnedOnly })}
      >
        Pinned only
      </Button>

      {(filters.search ||
        filters.type ||
        filters.createdById ||
        filters.occurredFrom ||
        filters.occurredTo ||
        filters.pinnedOnly) && (
        <Button
          type="button"
          variant="ghost"
          onClick={() =>
            onChange({
              search: '',
              type: '',
              createdById: '',
              occurredFrom: '',
              occurredTo: '',
              pinnedOnly: false,
            })
          }
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}
