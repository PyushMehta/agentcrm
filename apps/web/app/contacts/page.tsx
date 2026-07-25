'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Contact, ContactsQueryParams } from '@agentcrm/types';
import { CONTACT_SOURCES, CONTACT_STATUSES } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { listContacts, deleteContact, ApiError } from '@/lib/api-client';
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

const LIMIT = 10;
const ALL = '__all__';

export default function ContactsListPage() {
  const { session } = useAuth();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [meta, setMeta] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [sortBy, setSortBy] =
    useState<ContactsQueryParams['sortBy']>('createdAt');
  const [sortOrder, setSortOrder] =
    useState<ContactsQueryParams['sortOrder']>('desc');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  // Bumped after a mutation (delete) to force the effect below to refetch
  // without making it a dependency-tracked function reference.
  const [reloadToken, setReloadToken] = useState(0);

  // Data fetching is one of the effect use cases React's own docs endorse
  // (react.dev/learn/synchronizing-with-effects#fetching-data) — this
  // fetches whenever the session or any filter/sort/page/reload signal
  // changes, and ignores a stale in-flight response if a newer request
  // has already started (the `cancelled` guard).
  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      setError(null);
      try {
        const result = await listContacts(accessToken, {
          page,
          limit: LIMIT,
          search: search || undefined,
          status: (status || undefined) as ContactsQueryParams['status'],
          source: (source || undefined) as ContactsQueryParams['source'],
          sortBy,
          sortOrder,
        });
        if (cancelled) return;
        setContacts(result.data);
        setMeta(result.meta);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : 'Failed to load contacts.',
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run(session.accessToken);

    return () => {
      cancelled = true;
    };
  }, [session, page, search, status, source, sortBy, sortOrder, reloadToken]);

  async function handleDelete(id: string) {
    if (!session) return;
    if (!confirm('Delete this contact?')) return;
    try {
      await deleteContact(session.accessToken, id);
      setReloadToken((token) => token + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete contact.',
      );
    }
  }

  function handleSort(field: string) {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field as NonNullable<ContactsQueryParams['sortBy']>);
      setSortOrder('asc');
    }
    setPage(1);
  }

  const columns: DataTableColumn<Contact>[] = [
    {
      key: 'name',
      header: 'Name',
      sortField: 'firstName',
      render: (contact) => (
        <Link
          href={`/contacts/${contact.id}`}
          className="font-medium hover:underline"
        >
          {contact.firstName} {contact.lastName}
        </Link>
      ),
    },
    { key: 'email', header: 'Email', render: (c) => c.email ?? '—' },
    {
      key: 'company',
      header: 'Company',
      render: (c) =>
        c.company ? (
          <Link href={`/companies/${c.company.id}`} className="hover:underline">
            {c.company.name}
          </Link>
        ) : (
          '—'
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (c) => <Badge variant="secondary">{c.status}</Badge>,
    },
    {
      key: 'createdAt',
      header: 'Created',
      sortField: 'createdAt',
      render: (c) => new Date(c.createdAt).toLocaleDateString(),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (contact) => (
        <div className="flex justify-end gap-3">
          <Link
            href={`/contacts/${contact.id}/edit`}
            className="text-sm hover:underline"
          >
            Edit
          </Link>
          <button
            onClick={(e) => {
              e.stopPropagation();
              void handleDelete(contact.id);
            }}
            className="text-sm text-destructive hover:underline"
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Contacts</h1>
            <p className="text-sm text-muted-foreground">
              People at the companies you work with.
            </p>
          </div>
          <Link href="/contacts/new">
            <Button>New contact</Button>
          </Link>
        </div>

        <div className="flex flex-wrap gap-3">
          <Input
            placeholder="Search name, email, phone, company…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-72"
          />
          <Select
            items={{
              [ALL]: 'All statuses',
              ...Object.fromEntries(CONTACT_STATUSES.map((s) => [s, s])),
            }}
            value={status || ALL}
            onValueChange={(v) => {
              setStatus(v === ALL || v === null ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              {CONTACT_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
            <SelectTrigger className="w-44">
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
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DataTable
          columns={columns}
          data={contacts}
          getRowKey={(contact) => contact.id}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          isLoading={isLoading}
          emptyMessage="No contacts found."
        />

        <PaginationControls meta={meta} onPageChange={setPage} />
      </div>
    </AppShell>
  );
}
