'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell } from 'lucide-react';
import type { Notification } from '@agentcrm/types';
import {
  listUnreadNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '@/lib/api-client';
import { notificationLink } from '@/lib/notification-link';
import { cn } from '@/lib/utils';

const PREVIEW_LIMIT = 8;

/**
 * The global notification bell — lives in `AppShell`'s header, visible
 * on every authenticated page. No WebSocket, no polling: the unread
 * count is only ever refreshed by an actual fetch (on mount, on
 * opening the dropdown, and after any mark-read/mark-all-read action
 * taken from it) — see README.md "Notifications §Delivery" for why
 * that's a deliberate scope boundary, not a missing feature.
 */
export function NotificationBell({ accessToken }: { accessToken: string }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [unread, setUnread] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  async function refresh() {
    try {
      const result = await listUnreadNotifications(accessToken, {
        limit: PREVIEW_LIMIT,
      });
      setUnread(result.data);
      setUnreadCount(result.meta.total);
    } catch {
      // The bell degrading to "no badge" on a transient fetch failure is
      // acceptable — it never blocks the rest of the app from working.
    }
  }

  useEffect(() => {
    function mount() {
      void refresh();
    }
    mount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function handleOpen() {
    const next = !isOpen;
    setIsOpen(next);
    if (next) void refresh();
  }

  async function handleItemClick(notification: Notification) {
    setIsOpen(false);
    if (!notification.readAt) {
      try {
        await markNotificationRead(accessToken, notification.id);
      } catch {
        // Non-fatal — the row simply stays unread until the next refresh.
      }
    }
    void refresh();
    const link = notificationLink(notification);
    if (link) router.push(link);
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead(accessToken);
    } catch {
      // Non-fatal — the badge simply stays as-is until the next refresh.
    }
    void refresh();
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleOpen}
        aria-label="Notifications"
        className="relative flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-destructive-foreground">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-lg border bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10">
          <div className="flex items-center justify-between border-b px-3 py-2">
            <span className="text-sm font-medium">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {unread.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                You&rsquo;re all caught up.
              </p>
            ) : (
              unread.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => void handleItemClick(notification)}
                  className={cn(
                    'flex w-full flex-col gap-0.5 border-b px-3 py-2 text-left text-sm last:border-0 hover:bg-muted/50',
                  )}
                >
                  <span className="font-medium">{notification.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {notification.body}
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="border-t px-3 py-2">
            <Link
              href="/notifications"
              onClick={() => setIsOpen(false)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
