'use client';

import { useState } from 'react';
import type { EmailAccount } from '@agentcrm/types';
import {
  syncEmailAccount,
  disconnectEmailAccount,
  ApiError,
} from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const STATUS_VARIANT: Record<
  EmailAccount['status'],
  'secondary' | 'destructive' | 'outline'
> = {
  CONNECTED: 'secondary',
  DISCONNECTED: 'outline',
  ERROR: 'destructive',
};

export function AccountCard({
  account,
  accessToken,
  onChanged,
}: {
  account: EmailAccount;
  accessToken: string;
  onChanged: () => void;
}) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSync() {
    setIsSyncing(true);
    setError(null);
    setSyncMessage(null);
    try {
      const result = await syncEmailAccount(accessToken, account.id);
      setSyncMessage(
        `Synced — ${result.fetched} new message${result.fetched === 1 ? '' : 's'}, ${result.linked} linked.`,
      );
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sync failed.');
      onChanged();
    } finally {
      setIsSyncing(false);
    }
  }

  async function handleDisconnect() {
    if (!confirm(`Disconnect ${account.emailAddress}?`)) return;
    try {
      await disconnectEmailAccount(accessToken, account.id);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to disconnect.');
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base">
            {account.displayName ?? account.emailAddress}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {account.emailAddress}
          </p>
        </div>
        <Badge variant={STATUS_VARIANT[account.status]}>{account.status}</Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-muted-foreground">
          <span>
            SMTP: {account.smtpHost}:{account.smtpPort}
          </span>
          <span>
            IMAP: {account.imapHost}:{account.imapPort}
          </span>
          <span>
            Last synced:{' '}
            {account.lastSyncedAt
              ? new Date(account.lastSyncedAt).toLocaleString()
              : 'never'}
          </span>
        </div>

        {account.lastError && (
          <p className="text-destructive">{account.lastError}</p>
        )}
        {syncMessage && <p className="text-muted-foreground">{syncMessage}</p>}
        {error && <p className="text-destructive">{error}</p>}

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleSync()}
            disabled={isSyncing}
          >
            {isSyncing ? 'Syncing…' : 'Sync now'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleDisconnect()}
          >
            Disconnect
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
