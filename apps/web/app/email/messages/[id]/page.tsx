'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import type { EmailAccount, EmailMessage } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { getEmailThread, listEmailAccounts, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { MessageBubble } from '@/components/email/message-bubble';
import { ComposeDialog } from '@/components/email/compose-dialog';

/**
 * The Email viewer + Thread viewer, combined — a thread is just a list of
 * messages (see EmailSyncService/EmailSendService's threading algorithm),
 * so a single message's page always shows its whole thread, oldest first,
 * with the message that was actually clicked implicitly the most recent
 * for a fresh sync/send. Reply pre-fills ComposeDialog from the thread's
 * last message.
 */
export default function EmailThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const [thread, setThread] = useState<EmailMessage[]>([]);
  const [accounts, setAccounts] = useState<EmailAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isReplyOpen, setIsReplyOpen] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    getEmailThread(session.accessToken, id)
      .then((result) => {
        if (!cancelled) setThread(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load thread.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session, id, reloadToken]);

  useEffect(() => {
    if (!session) return;
    listEmailAccounts(session.accessToken)
      .then(setAccounts)
      .catch(() => {
        // Non-fatal — Reply is simply disabled if this fails.
      });
  }, [session]);

  const lastMessage = thread[thread.length - 1];
  const replyToAddress =
    lastMessage?.direction === 'INBOUND'
      ? lastMessage.fromAddress
      : lastMessage?.toAddresses[0];

  return (
    <AppShell>
      <div className="flex max-w-3xl flex-col gap-4">
        <Link
          href="/email/messages"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← Back to inbox
        </Link>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {thread.length > 0 && (
          <>
            <div className="flex items-start justify-between gap-4">
              <h1 className="text-xl font-bold tracking-tight">
                {thread[0].subject || '(no subject)'}
              </h1>
              <Button
                variant="outline"
                onClick={() => setIsReplyOpen(true)}
                disabled={accounts.length === 0}
              >
                Reply
              </Button>
            </div>

            <div className="flex flex-col gap-3">
              {thread.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
            </div>
          </>
        )}
      </div>

      {session && lastMessage && (
        <ComposeDialog
          open={isReplyOpen}
          onOpenChange={setIsReplyOpen}
          accessToken={session.accessToken}
          accounts={accounts}
          defaultAccountId={lastMessage.emailAccountId}
          defaultTo={replyToAddress}
          defaultSubject={
            lastMessage.subject.toLowerCase().startsWith('re:')
              ? lastMessage.subject
              : `Re: ${lastMessage.subject}`
          }
          inReplyToMessageId={lastMessage.messageId}
          onSent={() => setReloadToken((t) => t + 1)}
        />
      )}
    </AppShell>
  );
}
