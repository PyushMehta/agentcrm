'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { EmailMessage } from '@agentcrm/types';
import { ApiError } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * The Contact/Company page's "Email History" widget — GET
 * /email/contacts/:id/history or /email/companies/:id/history (see
 * EmailController), auto-populated by EmailLinkingService. Styled to sit
 * alongside EntityTimeline (same Card shell, same compact row list) so it
 * reads as part of the same history experience on the page, even though
 * it's backed by a separate query rather than one merged
 * Activity+EmailMessage feed — a deliberate scope decision (see
 * README.md "Email Integration §Architectural decisions").
 */
export function EmailHistoryCard({
  fetchHistory,
}: {
  fetchHistory: () => Promise<EmailMessage[]>;
}) {
  const [messages, setMessages] = useState<EmailMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setIsLoading(true);
      try {
        const result = await fetchHistory();
        if (!cancelled) setMessages(result);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Failed to load email history.',
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Email History</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {!isLoading && !error && messages.length === 0 && (
          <p className="text-sm text-muted-foreground">No emails yet.</p>
        )}
        {messages.map((message) => (
          <Link
            key={message.id}
            href={`/email/messages/${message.id}`}
            className="flex items-center justify-between gap-4 rounded-md px-2 py-1.5 text-sm hover:bg-muted/50"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Badge
                variant={
                  message.direction === 'INBOUND' ? 'secondary' : 'outline'
                }
                className="shrink-0"
              >
                {message.direction === 'INBOUND' ? 'In' : 'Out'}
              </Badge>
              <span className="truncate">
                {message.subject || '(no subject)'}
              </span>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {new Date(message.sentAt).toLocaleDateString()}
            </span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
