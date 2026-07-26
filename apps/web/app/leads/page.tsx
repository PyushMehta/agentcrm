'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Lead, LeadsQueryParams } from '@agentcrm/types';
import { CONTACT_SOURCES } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { listLeads, convertLead, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DataTable, type DataTableColumn } from '@/components/data-table';
import { PaginationControls } from '@/components/pagination-controls';

const LIMIT = 20;
const ALL = '__all__';

function scoreBadgeVariant(
  score: number | null,
): 'destructive' | 'secondary' | 'default' | 'outline' {
  if (score === null) return 'outline';
  if (score < 34) return 'destructive';
  if (score < 67) return 'secondary';
  return 'default';
}

/**
 * Leads — Contacts with `status: LEAD` (see LeadsService's class
 * comment; there is no separate Leads table). Same list-page pattern
 * as Contacts/Companies/Notifications: search + filters + `DataTable` +
 * `PaginationControls`, plus a checkbox column for bulk convert — the
 * one thing this page needs that those don't. Bulk convert calls
 * `POST /leads/:id/convert` once per selected lead (no bulk endpoint
 * exists — see README.md "Lead Management §API summary"), never links
 * a Deal (that's a per-lead decision made in `ConvertLeadModal`).
 */
export default function LeadsPage() {
  const { session } = useAuth();
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [meta, setMeta] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('');
  const [scoreMin, setScoreMin] = useState('');
  const [scoreMax, setScoreMax] = useState('');
  const [sortBy, setSortBy] = useState<LeadsQueryParams['sortBy']>('leadScore');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      setError(null);
      try {
        const result = await listLeads(accessToken, {
          page,
          limit: LIMIT,
          search: search || undefined,
          source: (source || undefined) as LeadsQueryParams['source'],
          scoreMin: scoreMin === '' ? undefined : Number(scoreMin),
          scoreMax: scoreMax === '' ? undefined : Number(scoreMax),
          sortBy,
          sortOrder,
        });
        if (cancelled) return;
        setLeads(result.data);
        setMeta(result.meta);
        setSelected(new Set());
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : 'Failed to load leads.',
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [
    session,
    page,
    search,
    source,
    scoreMin,
    scoreMax,
    sortBy,
    sortOrder,
    reloadToken,
  ]);

  function handleSort(field: string) {
    if (field === sortBy) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field as LeadsQueryParams['sortBy']);
      setSortOrder('desc');
    }
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleBulkConvert() {
    if (!session || selected.size === 0) return;
    if (!confirm(`Convert ${selected.size} lead(s) to Active?`)) return;
    setIsConverting(true);
    setError(null);
    try {
      for (const id of selected) {
        await convertLead(session.accessToken, id, {});
      }
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to convert leads.',
      );
    } finally {
      setIsConverting(false);
    }
  }

  const columns: DataTableColumn<Lead>[] = [
    {
      key: 'select',
      header: '',
      render: (lead) => (
        <input
          type="checkbox"
          checked={selected.has(lead.id)}
          onChange={() => toggleSelected(lead.id)}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Select ${lead.firstName} ${lead.lastName}`}
        />
      ),
    },
    {
      key: 'name',
      header: 'Name',
      render: (lead) => (
        <span className="font-medium">
          {lead.firstName} {lead.lastName}
        </span>
      ),
    },
    { key: 'email', header: 'Email', render: (lead) => lead.email ?? '—' },
    {
      key: 'company',
      header: 'Company',
      render: (lead) => lead.company?.name ?? '—',
    },
    {
      key: 'score',
      header: 'Score',
      sortField: 'leadScore',
      render: (lead) => (
        <Badge variant={scoreBadgeVariant(lead.leadScore)}>
          {lead.leadScore ?? 'unscored'}
        </Badge>
      ),
    },
    {
      key: 'source',
      header: 'Source',
      render: (lead) => lead.source ?? '—',
    },
    {
      key: 'createdAt',
      header: 'Created',
      sortField: 'createdAt',
      render: (lead) => new Date(lead.createdAt).toLocaleDateString(),
    },
  ];

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Leads</h1>
            <p className="text-sm text-muted-foreground">
              Contacts with status LEAD, scored and ready to convert.
            </p>
          </div>
          <Button
            onClick={() => void handleBulkConvert()}
            disabled={selected.size === 0 || isConverting}
          >
            {isConverting
              ? 'Converting…'
              : `Convert ${selected.size > 0 ? selected.size : ''} selected`}
          </Button>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <Input
            placeholder="Search name, email…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-64"
          />
          <Select
            items={{
              [ALL]: 'All sources',
              ...Object.fromEntries(CONTACT_SOURCES.map((s) => [s, s])),
            }}
            value={source || ALL}
            onValueChange={(v) => {
              setSource(v === ALL || v === null ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue placeholder="All sources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All sources</SelectItem>
              {CONTACT_SOURCES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground">Min score</label>
            <Input
              type="number"
              min={0}
              max={100}
              value={scoreMin}
              onChange={(e) => {
                setScoreMin(e.target.value);
                setPage(1);
              }}
              className="w-24"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground">Max score</label>
            <Input
              type="number"
              min={0}
              max={100}
              value={scoreMax}
              onChange={(e) => {
                setScoreMax(e.target.value);
                setPage(1);
              }}
              className="w-24"
            />
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DataTable
          columns={columns}
          data={leads}
          getRowKey={(lead) => lead.id}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          isLoading={isLoading}
          emptyMessage="No leads yet."
          onRowClick={(lead) => router.push(`/contacts/${lead.id}`)}
        />

        <PaginationControls meta={meta} onPageChange={setPage} />
      </div>
    </AppShell>
  );
}
