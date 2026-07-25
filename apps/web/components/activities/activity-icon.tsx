import { CheckSquare, Cog, Mail, Phone, StickyNote, Users } from 'lucide-react';
import type { ActivityType } from '@agentcrm/types';

const ICON_BY_TYPE: Record<ActivityType, typeof StickyNote> = {
  NOTE: StickyNote,
  MEETING: Users,
  CALL: Phone,
  EMAIL: Mail,
  TASK: CheckSquare,
  SYSTEM_EVENT: Cog,
};

/** A neutral icon circle differentiating Activity type by glyph, not
 * color — deliberately no per-type color-coding (rainbow badges), to
 * stay consistent with the rest of the app's restrained, single-accent
 * palette (see Sprint 3's Company/Contact badges) rather than
 * introducing a second visual language just for this one feature. */
export function ActivityIcon({
  type,
  className,
}: {
  type: ActivityType;
  className?: string;
}) {
  const Icon = ICON_BY_TYPE[type];
  return (
    <span
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground ${className ?? ''}`}
    >
      <Icon className="h-4 w-4" strokeWidth={1.75} />
    </span>
  );
}
