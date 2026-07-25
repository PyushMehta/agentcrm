'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { EmailAccount } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { listEmailAccounts, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { AccountCard } from '@/components/email/account-card';
import { ConnectAccountForm } from '@/components/email/connect-account-form';

export default function EmailAccountsPage() {
  const { session } = useAuth();
  const [accounts, setAccounts] = useState<EmailAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      try {
        const result = await listEmailAccounts(accessToken);
        if (!cancelled) setAccounts(result);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load accounts.',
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
  }, [session, reloadToken]);

  return (
    <AppShell>
      <div className="flex max-w-2xl flex-col gap-4">
        <div>
          <Link
            href="/email"
            className="text-sm text-muted-foreground hover:underline"
          >
            ← Back to Email
          </Link>
          <h1 className="mt-1 text-xl font-bold tracking-tight">
            Email accounts
          </h1>
          <p className="text-sm text-muted-foreground">
            Connect a mailbox to send email and sync your inbox into the CRM.
          </p>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {!isLoading && accounts.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No mailboxes connected yet.
          </p>
        )}

        {session && (
          <div className="flex flex-col gap-3">
            {accounts.map((account) => (
              <AccountCard
                key={account.id}
                account={account}
                accessToken={session.accessToken}
                onChanged={() => setReloadToken((t) => t + 1)}
              />
            ))}
          </div>
        )}

        {session && (
          <ConnectAccountForm
            accessToken={session.accessToken}
            onConnected={() => setReloadToken((t) => t + 1)}
          />
        )}
      </div>
    </AppShell>
  );
}
