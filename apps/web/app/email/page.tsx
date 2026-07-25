'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { EmailAccount, EmailMessage } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listEmailAccounts,
  listEmailMessages,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * The Email landing page — connected-account status at a glance plus a
 * recent-activity preview, linking out to the two working pages
 * (/email/accounts, /email/messages). Kept intentionally light: the
 * Inbox itself is the real "Email" experience.
 */
export default function EmailLandingPage() {
  const { session } = useAuth();
  const [accounts, setAccounts] = useState<EmailAccount[]>([]);
  const [recent, setRecent] = useState<EmailMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      try {
        const [accountsResult, messagesResult] = await Promise.all([
          listEmailAccounts(accessToken),
          listEmailMessages(accessToken, {
            page: 1,
            limit: 5,
            sortOrder: 'desc',
          }),
        ]);
        if (cancelled) return;
        setAccounts(accountsResult);
        setRecent(messagesResult.data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Failed to load email data.',
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session]);

  return (
    <AppShell>
      <div className="flex max-w-3xl flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Email</h1>
            <p className="text-sm text-muted-foreground">
              Connect a mailbox, send email, and keep it linked to your contacts
              and companies.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/email/accounts">
              <Button variant="outline">Manage accounts</Button>
            </Link>
            <Link href="/email/messages">
              <Button>Open inbox</Button>
            </Link>
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Connected accounts {accounts.length > 0 && `(${accounts.length})`}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!isLoading && accounts.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No mailbox connected yet.{' '}
                <Link href="/email/accounts" className="underline">
                  Connect one
                </Link>{' '}
                to start sending and syncing email.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {accounts.map((account) => (
                  <div
                    key={account.id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span>{account.displayName ?? account.emailAddress}</span>
                    <Badge
                      variant={
                        account.status === 'CONNECTED'
                          ? 'secondary'
                          : account.status === 'ERROR'
                            ? 'destructive'
                            : 'outline'
                      }
                    >
                      {account.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent messages</CardTitle>
          </CardHeader>
          <CardContent>
            {!isLoading && recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">No messages yet.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {recent.map((message) => (
                  <Link
                    key={message.id}
                    href={`/email/messages/${message.id}`}
                    className="flex items-center justify-between gap-4 rounded-md px-2 py-1.5 text-sm hover:bg-muted/50"
                  >
                    <span className="truncate">
                      {message.subject || '(no subject)'}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(message.sentAt).toLocaleDateString()}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
