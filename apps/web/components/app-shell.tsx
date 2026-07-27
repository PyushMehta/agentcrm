'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { NotificationBell } from '@/components/notifications/notification-bell';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { href: '/contacts', label: 'Contacts' },
  { href: '/leads', label: 'Leads' },
  { href: '/companies', label: 'Companies' },
  { href: '/deals', label: 'Deals' },
  { href: '/activities', label: 'Activities' },
  { href: '/knowledge-base', label: 'Knowledge Base' },
  { href: '/automation', label: 'Automation' },
  { href: '/chat', label: 'Chat' },
  { href: '/email', label: 'Email' },
  { href: '/admin/import-export', label: 'Import/Export' },
  { href: '/admin/settings/custom-fields', label: 'Custom Fields' },
  { href: '/admin/duplicates', label: 'Duplicates' },
  { href: '/settings', label: 'Settings' },
];

/**
 * Shared shell for every authenticated page. Handles the one auth-gating
 * rule this frontend needs: if the silent refresh-on-mount (AuthProvider)
 * didn't produce a session, bounce to /login. Client-side only — see the
 * "why" note in the Sprint 2 report about this being a deliberate
 * simplification for a starter kit, not a production multi-layer
 * auth-gating strategy.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { session, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !session) {
      router.replace('/login');
    }
  }, [isLoading, session, router]);

  if (isLoading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
  }

  if (!session) {
    return null;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b px-6 py-3">
        <div className="flex items-center gap-6">
          <Link href="/contacts" className="font-semibold tracking-tight">
            AgentCRM
          </Link>
          <nav className="flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                  pathname.startsWith(link.href)
                    ? 'bg-secondary text-secondary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <NotificationBell accessToken={session.accessToken} />
          <span>
            {session.organization.name} &middot; {session.user.name}
          </span>
          <Button
            variant="outline"
            onClick={() => {
              void logout().then(() => router.push('/login'));
            }}
          >
            Log out
          </Button>
        </div>
      </header>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
