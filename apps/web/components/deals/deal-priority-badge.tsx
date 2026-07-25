import type { DealPriority } from '@agentcrm/types';
import { Badge } from '@/components/ui/badge';

const PRIORITY_LABELS: Record<DealPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

// LOW/MEDIUM reuse the app's existing neutral Badge variants (outline/
// secondary); HIGH/URGENT get a deliberate amber/red accent — the one
// place this sprint reaches for semantic color beyond the app's
// restrained neutral palette, because deal priority (unlike Activity
// type in Sprint 4) genuinely needs to catch the eye at a glance on a
// dense board. Kept to two extra colors, not a rainbow.
const PRIORITY_CLASSNAMES: Record<DealPriority, string> = {
  LOW: '',
  MEDIUM: '',
  HIGH: 'border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300',
  URGENT: '',
};

const PRIORITY_VARIANT: Record<
  DealPriority,
  'outline' | 'secondary' | 'destructive'
> = {
  LOW: 'outline',
  MEDIUM: 'secondary',
  HIGH: 'secondary',
  URGENT: 'destructive',
};

export function DealPriorityBadge({ priority }: { priority: DealPriority }) {
  return (
    <Badge
      variant={PRIORITY_VARIANT[priority]}
      className={PRIORITY_CLASSNAMES[priority]}
    >
      {PRIORITY_LABELS[priority]}
    </Badge>
  );
}
