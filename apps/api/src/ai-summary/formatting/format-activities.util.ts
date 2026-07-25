import type { Activity } from '@agentcrm/types';

/**
 * Renders a list of Activities as compact, dated lines for a prompt's
 * "recent activity" section — shared by every *SummaryService so this
 * formatting decision (what a line looks like, how to handle "no
 * activity") is made once, not five times. Deliberately drops
 * `content` (can be long, markdown-formatted user text) in favor of just
 * `title` — full note bodies would blow past a reasonable prompt size
 * for little summarization benefit; the model gets titles/types/timing
 * to reason over, not a wall of raw notes.
 */
export function formatActivitiesForPrompt(activities: Activity[]): string {
  if (activities.length === 0) {
    return '(no recorded activity)';
  }
  return activities
    .map((activity) => {
      const pinnedTag = activity.pinned ? ' [pinned]' : '';
      return `- [${activity.type}] ${activity.occurredAt}: ${activity.title}${pinnedTag}`;
    })
    .join('\n');
}
