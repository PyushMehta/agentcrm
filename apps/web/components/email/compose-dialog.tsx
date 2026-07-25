'use client';

import { useEffect, useState } from 'react';
import type { EmailAccount, EmailMessage } from '@agentcrm/types';
import { sendEmail, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/**
 * Send email + reply, in one component — a reply is just a send with
 * `inReplyToMessageId` and the To/Subject fields pre-filled, so there's no
 * separate "reply form." Used both from the Inbox (new message, no
 * pre-fill) and the Thread viewer (reply, fully pre-filled).
 */
export function ComposeDialog({
  open,
  onOpenChange,
  accessToken,
  accounts,
  defaultAccountId,
  defaultTo,
  defaultSubject,
  inReplyToMessageId,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string;
  accounts: EmailAccount[];
  defaultAccountId?: string;
  defaultTo?: string;
  defaultSubject?: string;
  inReplyToMessageId?: string;
  onSent: (message: EmailMessage) => void;
}) {
  const [accountId, setAccountId] = useState(
    defaultAccountId ?? accounts[0]?.id ?? '',
  );
  const [to, setTo] = useState(defaultTo ?? '');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [subject, setSubject] = useState(defaultSubject ?? '');
  const [body, setBody] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    function resetForm() {
      setAccountId(defaultAccountId ?? accounts[0]?.id ?? '');
      setTo(defaultTo ?? '');
      setCc('');
      setBcc('');
      setSubject(defaultSubject ?? '');
      setBody('');
      setError(null);
    }
    resetForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultAccountId, defaultTo, defaultSubject]);

  function splitAddresses(value: string): string[] {
    return value
      .split(',')
      .map((address) => address.trim())
      .filter((address) => address.length > 0);
  }

  async function handleSubmit() {
    if (!accountId || isSending) return;
    setError(null);
    setIsSending(true);
    try {
      const message = await sendEmail(accessToken, accountId, {
        to: splitAddresses(to),
        cc: cc ? splitAddresses(cc) : undefined,
        bcc: bcc ? splitAddresses(bcc) : undefined,
        subject,
        bodyText: body,
        inReplyToMessageId,
      });
      onSent(message);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send email.');
    } finally {
      setIsSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader onClose={() => onOpenChange(false)}>
          <DialogTitle>
            {inReplyToMessageId ? 'Reply' : 'New email'}
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {accounts.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="compose-account">From</Label>
              <Select
                items={Object.fromEntries(
                  accounts.map((account) => [
                    account.id,
                    account.displayName ?? account.emailAddress,
                  ]),
                )}
                value={accountId}
                onValueChange={(value) => setAccountId(value ?? '')}
              >
                <SelectTrigger id="compose-account" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.displayName ?? account.emailAddress}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="compose-to">To</Label>
            <Input
              id="compose-to"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="name@example.com, another@example.com"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="compose-cc">Cc</Label>
              <Input
                id="compose-cc"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="compose-bcc">Bcc</Label>
              <Input
                id="compose-bcc"
                value={bcc}
                onChange={(e) => setBcc(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="compose-subject">Subject</Label>
            <Input
              id="compose-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="compose-body">Message</Label>
            <Textarea
              id="compose-body"
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void handleSubmit()}
              disabled={
                isSending || !accountId || !to.trim() || !subject.trim()
              }
            >
              {isSending ? 'Sending…' : 'Send'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
