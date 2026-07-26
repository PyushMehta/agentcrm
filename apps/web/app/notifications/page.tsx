'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Notification, NotificationsQueryParams } from '@agentcrm/types';
import { NOTIFICATION_PRIORITIES, NOTIFICATION_TYPES } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  ApiError,
} from '@/lib/api-client';
import { notificationLink } from '@/lib/notification-link';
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

const PRIORITY_VARIANT: Record<
  (typeof NOTIFICATION_PRIORITIES)[number],
  'secondary' | 'outline' | 'destructive'
> = {
  LOW: 'outline',
  MEDIUM: 'secondary',
  HIGH: 'destructive',
  URGENT: 'destructive',
};

const TYPE_LABELS: Record<(typeof NOTIFICATION_TYPES)[number], string> = {
  DEAL_CREATED: 'Deal created',
  DEAL_MOVED: 'Deal moved',
  DEAL_WON: 'Deal won',
  DEAL_LOST: 'Deal lost',
  COMPANY_CREATED: 'Company created',
  CONTACT_CREATED: 'Contact created',
  WORKFLOW_EXECUTED: 'Workflow executed',
  WORKFLOW_FAILED: 'Workflow failed',
  AI_SUMMARY_GENERATED: 'AI summary generated',
  AI_SALES_GENERATED: 'AI sales insight generated',
  RAG_DOCUMENT_UPLOADED: 'Document uploaded',
  CHAT_CONVERSATION_STARTED: 'Conversation started',
  AGENT_TOOL_EXECUTED: 'Agent tool executed',
  EMAIL_RECEIVED: 'Email received',
  EMAIL_SENT: 'Email sent',
  EMAIL_SYNC_FAILED: 'Email sync failed',
  LEAD_CONVERTED: 'Lead converted',
};

/**
 * The full Notifications page — GET /notifications, search + type/
 * priority/read filters + pagination, matching the Contacts/Companies/
 * Email Inbox list-page pattern (DataTable + PaginationControls). The
 * bell's dropdown (Sprint 14's other surface) is a lightweight preview
 * of the same data; this page is the real search/filter/manage surface.
 */
export default function NotificationsPage() {
  const { session } = useAuth();
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [meta, setMeta] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [priority, setPriority] = useState('');
  const [isRead, setIsRead] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      setError(null);
      try {
        const result = await listNotifications(accessToken, {
          page,
          limit: LIMIT,
          search: search || undefined,
          type: (type || undefined) as NotificationsQueryParams['type'],
          priority: (priority ||
            undefined) as NotificationsQueryParams['priority'],
          isRead: isRead === '' ? undefined : isRead === 'true',
        });
        if (cancelled) return;
        setNotifications(result.data);
        setMeta(result.meta);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiError
            ? err.message
            : 'Failed to load notifications.',
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session, page, search, type, priority, isRead, reloadToken]);

  async function handleMarkRead(id: string) {
    if (!session) return;
    try {
      await markNotificationRead(session.accessToken, id);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to mark read.');
    }
  }

  async function handleMarkAllRead() {
    if (!session) return;
    try {
      await markAllNotificationsRead(session.accessToken);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to mark all read.',
      );
    }
  }

  async function handleDelete(id: string) {
    if (!session) return;
    try {
      await deleteNotification(session.accessToken, id);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete.');
    }
  }

  const columns: DataTableColumn<Notification>[] = [
    {
      key: 'title',
      header: 'Notification',
      render: (n) => (
        <button
          type="button"
          onClick={() => {
            if (!n.readAt) void handleMarkRead(n.id);
            const link = notificationLink(n);
            if (link) router.push(link);
          }}
          className="flex flex-col items-start text-left"
        >
          <span className={n.readAt ? 'font-normal' : 'font-semibold'}>
            {n.title}
          </span>
          <span className="text-xs text-muted-foreground">{n.body}</span>
        </button>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (n) => <Badge variant="outline">{TYPE_LABELS[n.type]}</Badge>,
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (n) => (
        <Badge variant={PRIORITY_VARIANT[n.priority]}>{n.priority}</Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (n) =>
        n.readAt ? (
          <span className="text-xs text-muted-foreground">Read</span>
        ) : (
          <Badge variant="secondary">Unread</Badge>
        ),
    },
    {
      key: 'createdAt',
      header: 'Date',
      render: (n) => new Date(n.createdAt).toLocaleString(),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (n) => (
        <div className="flex justify-end gap-3">
          {!n.readAt && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                void handleMarkRead(n.id);
              }}
              className="text-sm hover:underline"
            >
              Mark read
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              void handleDelete(n.id);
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
            <h1 className="text-xl font-bold tracking-tight">Notifications</h1>
            <p className="text-sm text-muted-foreground">
              Everything important that has happened across your CRM.
            </p>
          </div>
          <Button variant="outline" onClick={() => void handleMarkAllRead()}>
            Mark all read
          </Button>
        </div>

        <div className="flex flex-wrap gap-3">
          <Input
            placeholder="Search title, body…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-72"
          />
          <Select
            items={{
              [ALL]: 'All types',
              ...Object.fromEntries(
                NOTIFICATION_TYPES.map((t) => [t, TYPE_LABELS[t]]),
              ),
            }}
            value={type || ALL}
            onValueChange={(v) => {
              setType(v === ALL || v === null ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-52">
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All types</SelectItem>
              {NOTIFICATION_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            items={{
              [ALL]: 'All priorities',
              ...Object.fromEntries(NOTIFICATION_PRIORITIES.map((p) => [p, p])),
            }}
            value={priority || ALL}
            onValueChange={(v) => {
              setPriority(v === ALL || v === null ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All priorities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All priorities</SelectItem>
              {NOTIFICATION_PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            items={{ [ALL]: 'All', false: 'Unread', true: 'Read' }}
            value={isRead || ALL}
            onValueChange={(v) => {
              setIsRead(v === ALL || v === null ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All</SelectItem>
              <SelectItem value="false">Unread</SelectItem>
              <SelectItem value="true">Read</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DataTable
          columns={columns}
          data={notifications}
          getRowKey={(n) => n.id}
          isLoading={isLoading}
          emptyMessage="No notifications yet."
        />

        <PaginationControls meta={meta} onPageChange={setPage} />
      </div>
    </AppShell>
  );
}
