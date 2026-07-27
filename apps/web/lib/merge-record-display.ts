import type { MergeableRecord, MergeEntityType } from '@agentcrm/types';

/** A record's one-line display name — Contact: "First Last", Company/
 * Deal: `name` — the one place the frontend needs to branch on entity
 * type just to answer "what do I call this record," mirroring the
 * backend's `toRuleMatchable` (apps/api/src/duplicate-detection/utils/
 * record-adapter.util.ts). */
export function recordDisplayName(
  entityType: MergeEntityType,
  record: MergeableRecord,
): string {
  if (entityType === 'CONTACT' && 'firstName' in record) {
    return `${record.firstName} ${record.lastName}`;
  }
  if ('name' in record) return record.name;
  return record.id;
}
