'use client';

import { useEffect, useState } from 'react';
import type { MergeEntityType, MergeHistoryRecord } from '@agentcrm/types';
import { listMergeHistory, ApiError } from '@/lib/api-client';
import { DataTable, type DataTableColumn } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';

const STATUS_VARIANT: Record<
  MergeHistoryRecord['status'],
  'default' | 'destructive'
> = {
  SUCCESS: 'default',
  FAILED: 'destructive',
};

/** The audit trail — who merged what, when, which fields were kept.
 * Read-only, no undo control anywhere here: see README.md "Duplicate
 * Detection & Merge §Why merge is immutable, not reversible." Clicking
 * a row expands `fieldsKept` inline, same "no separate detail fetch
 * needed" pattern Sprint 16's `ImportHistoryTable` established. */
export function MergeHistoryTable({
  accessToken,
  entityType,
}: {
  accessToken: string;
  entityType?: MergeEntityType;
}) {
  const [records, setRecords] = useState<MergeHistoryRecord[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function run() {
      listMergeHistory(accessToken, { entityType, limit: 50 })
        .then((result) => setRecords(result.data))
        .catch((err) =>
          setError(
            err instanceof ApiError ? err.message : 'Failed to load history.',
          ),
        );
    }
    run();
  }, [accessToken, entityType]);

  const columns: DataTableColumn<MergeHistoryRecord>[] = [
    {
      key: 'entityType',
      header: 'Type',
      render: (r) => <Badge variant="secondary">{r.entityType}</Badge>,
    },
    {
      key: 'ids',
      header: 'Source → Target',
      render: (r) => (
        <span className="font-mono text-xs">
          {r.sourceId.slice(0, 8)} → {r.targetId.slice(0, 8)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={STATUS_VARIANT[r.status]}>{r.status}</Badge>
      ),
    },
    { key: 'mergedBy', header: 'Merged by', render: (r) => r.mergedBy.name },
    {
      key: 'createdAt',
      header: 'When',
      render: (r) => new Date(r.createdAt).toLocaleString(),
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <DataTable
        columns={columns}
        data={records}
        getRowKey={(r) => r.id}
        emptyMessage="No merges recorded yet."
        onRowClick={(r) => setExpandedId(expandedId === r.id ? null : r.id)}
      />
      {expandedId && (
        <div className="rounded-md border p-3 text-xs">
          {(() => {
            const record = records.find((r) => r.id === expandedId);
            if (!record) return null;
            return (
              <div className="flex flex-col gap-2">
                {record.error && (
                  <p className="text-destructive">{record.error}</p>
                )}
                <p className="font-medium text-muted-foreground">Fields kept</p>
                <pre className="overflow-x-auto whitespace-pre-wrap">
                  {JSON.stringify(record.fieldsKept, null, 2)}
                </pre>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
