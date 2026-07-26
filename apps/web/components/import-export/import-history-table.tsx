'use client';

import { useEffect, useState } from 'react';
import type { DataImportRecord } from '@agentcrm/types';
import { listImportHistory, ApiError } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type DataTableColumn } from '@/components/data-table';
import { PaginationControls } from '@/components/pagination-controls';

const LIMIT = 20;

const STATUS_VARIANT: Record<
  DataImportRecord['status'],
  'secondary' | 'destructive' | 'outline'
> = {
  SUCCESS: 'secondary',
  FAILED: 'destructive',
  PENDING: 'outline',
};

/** Every list row already carries its own `errorsSummary`/
 * `errorsDetail` (see DataImportResponseDto) — no separate detail
 * endpoint exists (see README.md "Import / Export §API summary"), so
 * "click row for details" expands inline from data already in hand. */
export function ImportHistoryTable({ accessToken }: { accessToken: string }) {
  const [imports, setImports] = useState<DataImportRecord[]>([]);
  const [meta, setMeta] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    function run() {
      setIsLoading(true);
      listImportHistory(accessToken, { page, limit: LIMIT })
        .then((result) => {
          if (cancelled) return;
          setImports(result.data);
          setMeta(result.meta);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(
              err instanceof ApiError ? err.message : 'Failed to load history.',
            );
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [accessToken, page]);

  const expanded = imports.find((i) => i.id === expandedId);

  const columns: DataTableColumn<DataImportRecord>[] = [
    { key: 'entityType', header: 'Entity', render: (i) => i.entityType },
    { key: 'recordCount', header: 'Records', render: (i) => i.recordCount },
    {
      key: 'status',
      header: 'Status',
      render: (i) => (
        <Badge variant={STATUS_VARIANT[i.status]}>{i.status}</Badge>
      ),
    },
    {
      key: 'mappingName',
      header: 'Mapping',
      render: (i) => i.mappingName ?? '—',
    },
    { key: 'user', header: 'By', render: (i) => i.user.name },
    {
      key: 'createdAt',
      header: 'Date',
      render: (i) => new Date(i.createdAt).toLocaleString(),
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Import history</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && <p className="text-sm text-destructive">{error}</p>}

        <DataTable
          columns={columns}
          data={imports}
          getRowKey={(i) => i.id}
          isLoading={isLoading}
          emptyMessage="No imports yet."
          onRowClick={(i) =>
            setExpandedId((prev) => (prev === i.id ? null : i.id))
          }
        />

        {expanded && (
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="mb-2 font-medium">
              {expanded.entityType} import — {expanded.status}
            </p>
            {expanded.errorsSummary && <p>{expanded.errorsSummary}</p>}
            {expanded.errorsDetail && expanded.errorsDetail.length > 0 && (
              <table className="mt-2 w-full text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="p-1">Row</th>
                    <th className="p-1">Field</th>
                    <th className="p-1">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {expanded.errorsDetail.map((e, idx) => (
                    <tr key={idx} className="border-t">
                      <td className="p-1">{e.rowNumber}</td>
                      <td className="p-1">{e.field}</td>
                      <td className="p-1">{e.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Field mapping used:{' '}
              {Object.entries(expanded.fieldMapping)
                .map(([k, v]) => `${k} → ${v}`)
                .join(', ') || '(none)'}
            </p>
          </div>
        )}

        <PaginationControls meta={meta} onPageChange={setPage} />
      </CardContent>
    </Card>
  );
}
