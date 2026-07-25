'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  EmailAccount,
  EmailMessage,
  EmailMessagesQueryParams,
} from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listEmailAccounts,
  listEmailMessages,
  ApiError,
} from '@/lib/api-client';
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
import { ComposeDialog } from '@/components/email/compose-dialog';

const LIMIT = 20;
const ALL = '__all__';

/**
 * The Inbox — GET /email/messages, search + account/direction filters +
 * pagination, matching the Contacts/Companies list page pattern
 * (DataTable + PaginationControls). Clicking a row opens the Email
 * viewer / Thread viewer at /email/messages/:id.
 */
export default function EmailMessagesPage() {
  const { session } = useAuth();
  const router = useRouter();
  const [accounts, setAccounts] = useState<EmailAccount[]>([]);
  const [messages, setMessages] = useState<EmailMessage[]>([]);
  const [meta, setMeta] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [emailAccountId, setEmailAccountId] = useState('');
  const [direction, setDirection] =
    useState<EmailMessagesQueryParams['direction']>();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  // Bumped after sending a message to force the effect below to refetch
  // even when `page` doesn't change (e.g. sending while already on page 1)
  // — same pattern as the Contacts list page's `reloadToken`.
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    listEmailAccounts(session.accessToken)
      .then(setAccounts)
      .catch(() => {
        // The account list is only needed for the filter dropdown and the
        // Compose dialog's From selector — a failure here isn't fatal to
        // viewing the inbox itself.
      });
  }, [session]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      setError(null);
      try {
        const result = await listEmailMessages(accessToken, {
          page,
          limit: LIMIT,
          search: search || undefined,
          emailAccountId: emailAccountId || undefined,
          direction,
          sortOrder: 'desc',
        });
        if (cancelled) return;
        setMessages(result.data);
        setMeta(result.meta);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : 'Failed to load messages.',
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session, page, search, emailAccountId, direction, reloadToken]);

  const columns: DataTableColumn<EmailMessage>[] = [
    {
      key: 'direction',
      header: '',
      className: 'w-16',
      render: (m) => (
        <Badge variant={m.direction === 'INBOUND' ? 'secondary' : 'outline'}>
          {m.direction === 'INBOUND' ? 'In' : 'Out'}
        </Badge>
      ),
    },
    {
      key: 'from',
      header: 'From / To',
      render: (m) => (
        <span className="text-sm">
          {m.direction === 'INBOUND'
            ? m.fromName || m.fromAddress
            : m.toAddresses.join(', ') || '—'}
        </span>
      ),
    },
    {
      key: 'subject',
      header: 'Subject',
      render: (m) => (
        <div className="max-w-md">
          <p className="truncate font-medium">{m.subject || '(no subject)'}</p>
          {m.snippet && (
            <p className="truncate text-xs text-muted-foreground">
              {m.snippet}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'linked',
      header: 'Linked to',
      render: (m) =>
        m.contact ? (
          <Badge variant="outline">
            {m.contact.firstName} {m.contact.lastName}
          </Badge>
        ) : m.company ? (
          <Badge variant="outline">{m.company.name}</Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (m) => (
        <Badge variant={m.status === 'FAILED' ? 'destructive' : 'secondary'}>
          {m.status}
        </Badge>
      ),
    },
    {
      key: 'sentAt',
      header: 'Date',
      render: (m) => new Date(m.sentAt).toLocaleString(),
    },
  ];

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Inbox</h1>
            <p className="text-sm text-muted-foreground">
              Every synced and sent email across your connected mailboxes.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/email/accounts">
              <Button variant="outline">Accounts</Button>
            </Link>
            <Button
              onClick={() => setIsComposeOpen(true)}
              disabled={accounts.length === 0}
            >
              Compose
            </Button>
          </div>
        </div>

        {accounts.length === 0 && !isLoading && (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            No mailbox connected yet.{' '}
            <Link href="/email/accounts" className="underline">
              Connect an account
            </Link>{' '}
            to start sending and syncing email.
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <Input
            placeholder="Search subject, sender, body…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-72"
          />
          {accounts.length > 1 && (
            <Select
              items={{
                [ALL]: 'All accounts',
                ...Object.fromEntries(
                  accounts.map((a) => [a.id, a.displayName ?? a.emailAddress]),
                ),
              }}
              value={emailAccountId || ALL}
              onValueChange={(v) => {
                setEmailAccountId(v === ALL || v === null ? '' : v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-52">
                <SelectValue placeholder="All accounts" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All accounts</SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.displayName ?? a.emailAddress}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select
            items={{
              [ALL]: 'All directions',
              INBOUND: 'Inbound',
              OUTBOUND: 'Outbound',
            }}
            value={direction ?? ALL}
            onValueChange={(v) => {
              setDirection(
                v === ALL || v === null
                  ? undefined
                  : (v as EmailMessagesQueryParams['direction']),
              );
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All directions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All directions</SelectItem>
              <SelectItem value="INBOUND">Inbound</SelectItem>
              <SelectItem value="OUTBOUND">Outbound</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DataTable
          columns={columns}
          data={messages}
          getRowKey={(m) => m.id}
          isLoading={isLoading}
          emptyMessage="No email messages yet."
          onRowClick={(m) => router.push(`/email/messages/${m.id}`)}
        />

        <PaginationControls meta={meta} onPageChange={setPage} />
      </div>

      {session && (
        <ComposeDialog
          open={isComposeOpen}
          onOpenChange={setIsComposeOpen}
          accessToken={session.accessToken}
          accounts={accounts}
          onSent={() => {
            setPage(1);
            setReloadToken((t) => t + 1);
          }}
        />
      )}
    </AppShell>
  );
}
