import type { EmailMessage } from '@agentcrm/types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { stripHtmlToText } from '@/lib/strip-html';
import { Paperclip } from 'lucide-react';

/**
 * One message inside a Thread viewer. Body rendering never uses
 * `dangerouslySetInnerHTML` on `bodyHtml` — see lib/strip-html.ts for why.
 */
export function MessageBubble({ message }: { message: EmailMessage }) {
  const body =
    message.bodyText ??
    (message.bodyHtml ? stripHtmlToText(message.bodyHtml) : null);

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium">
            {message.direction === 'INBOUND'
              ? message.fromName || message.fromAddress
              : `To: ${message.toAddresses.join(', ')}`}
          </p>
          <p className="text-xs text-muted-foreground">
            {new Date(message.sentAt).toLocaleString()}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Badge
            variant={message.direction === 'INBOUND' ? 'secondary' : 'outline'}
          >
            {message.direction === 'INBOUND' ? 'Inbound' : 'Outbound'}
          </Badge>
          {message.status === 'FAILED' && (
            <Badge variant="destructive">Failed</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p className="whitespace-pre-wrap">{body ?? '(no content)'}</p>
        {message.attachments.length > 0 && (
          <div className="flex flex-col gap-1 border-t pt-3">
            {message.attachments.map((attachment) => (
              <div
                key={attachment.id}
                className="flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Paperclip className="h-3 w-3" />
                <span>{attachment.filename}</span>
                <span>({formatBytes(attachment.sizeBytes)})</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
