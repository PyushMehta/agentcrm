'use client';

import { useState } from 'react';
import type { ConnectEmailAccountInput } from '@agentcrm/types';
import { connectEmailAccount, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const EMPTY_FORM: ConnectEmailAccountInput = {
  emailAddress: '',
  displayName: '',
  smtpHost: '',
  smtpPort: 587,
  smtpSecure: false,
  smtpUsername: '',
  smtpPassword: '',
  imapHost: '',
  imapPort: 993,
  imapSecure: true,
  imapUsername: '',
  imapPassword: '',
};

/**
 * "Connect account" — a single form covering both the SMTP (send) and
 * IMAP (fetch) sides, since the brief models one `EmailAccount` as one
 * mailbox with both. A real SMTP + IMAP handshake happens server-side
 * before anything is saved (see EmailService.connectAccount) — a wrong
 * password surfaces here as a 400 with the actual server rejection
 * reason, not a generic failure.
 */
export function ConnectAccountForm({
  accessToken,
  onConnected,
}: {
  accessToken: string;
  onConnected: () => void;
}) {
  const [values, setValues] = useState<ConnectEmailAccountInput>(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof ConnectEmailAccountInput>(
    key: K,
    value: ConnectEmailAccountInput[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit() {
    setError(null);
    setIsSubmitting(true);
    try {
      await connectEmailAccount(accessToken, {
        ...values,
        displayName: values.displayName || undefined,
      });
      setValues(EMPTY_FORM);
      onConnected();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to connect account.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const canSubmit =
    values.emailAddress &&
    values.smtpHost &&
    values.smtpUsername &&
    values.smtpPassword &&
    values.imapHost &&
    values.imapUsername &&
    values.imapPassword;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Connect a mailbox</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Email address" htmlFor="emailAddress">
            <Input
              id="emailAddress"
              type="email"
              value={values.emailAddress}
              onChange={(e) => set('emailAddress', e.target.value)}
            />
          </Field>
          <Field label="Display name" htmlFor="displayName">
            <Input
              id="displayName"
              value={values.displayName ?? ''}
              onChange={(e) => set('displayName', e.target.value)}
            />
          </Field>
        </div>

        <div className="grid grid-cols-[2fr_1fr_auto] items-end gap-4 border-t pt-4">
          <Field label="SMTP host" htmlFor="smtpHost">
            <Input
              id="smtpHost"
              value={values.smtpHost}
              onChange={(e) => set('smtpHost', e.target.value)}
            />
          </Field>
          <Field label="Port" htmlFor="smtpPort">
            <Input
              id="smtpPort"
              type="number"
              value={values.smtpPort}
              onChange={(e) => set('smtpPort', Number(e.target.value))}
            />
          </Field>
          <div className="flex items-center gap-2 pb-2">
            <Switch
              id="smtpSecure"
              checked={values.smtpSecure ?? false}
              onCheckedChange={(v) => set('smtpSecure', v)}
            />
            <Label htmlFor="smtpSecure">TLS</Label>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="SMTP username" htmlFor="smtpUsername">
            <Input
              id="smtpUsername"
              value={values.smtpUsername}
              onChange={(e) => set('smtpUsername', e.target.value)}
            />
          </Field>
          <Field label="SMTP password" htmlFor="smtpPassword">
            <Input
              id="smtpPassword"
              type="password"
              value={values.smtpPassword}
              onChange={(e) => set('smtpPassword', e.target.value)}
            />
          </Field>
        </div>

        <div className="grid grid-cols-[2fr_1fr_auto] items-end gap-4 border-t pt-4">
          <Field label="IMAP host" htmlFor="imapHost">
            <Input
              id="imapHost"
              value={values.imapHost}
              onChange={(e) => set('imapHost', e.target.value)}
            />
          </Field>
          <Field label="Port" htmlFor="imapPort">
            <Input
              id="imapPort"
              type="number"
              value={values.imapPort}
              onChange={(e) => set('imapPort', Number(e.target.value))}
            />
          </Field>
          <div className="flex items-center gap-2 pb-2">
            <Switch
              id="imapSecure"
              checked={values.imapSecure ?? true}
              onCheckedChange={(v) => set('imapSecure', v)}
            />
            <Label htmlFor="imapSecure">TLS</Label>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="IMAP username" htmlFor="imapUsername">
            <Input
              id="imapUsername"
              value={values.imapUsername}
              onChange={(e) => set('imapUsername', e.target.value)}
            />
          </Field>
          <Field label="IMAP password" htmlFor="imapPassword">
            <Input
              id="imapPassword"
              type="password"
              value={values.imapPassword}
              onChange={(e) => set('imapPassword', e.target.value)}
            />
          </Field>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div>
          <Button
            onClick={() => void handleSubmit()}
            disabled={!canSubmit || isSubmitting}
          >
            {isSubmitting ? 'Connecting…' : 'Connect'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
