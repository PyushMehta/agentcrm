import { Injectable } from '@nestjs/common';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import type { AddressObject, ParsedMail } from 'mailparser';
import { EmailProviderError } from '../errors/email-provider.error';
import type {
  EmailAccountCredentials,
  EmailFetchProvider,
  FetchedEmail,
  FetchedEmailAddress,
} from './email-provider.interface';

/**
 * The `EmailFetchProvider` implementation — wraps imapflow (connection +
 * mailbox/fetch protocol) and mailparser (turns each message's raw RFC822
 * source into a structured object: addresses, subject, text/html bodies,
 * attachment metadata). Only INBOX is synced (not part of this sprint's
 * scope — no folder picker, per the brief's feature list).
 *
 * `fetchMessagesSince` is the one method EmailSyncService calls; see its
 * class comment for the incremental-sync design this implements.
 */
@Injectable()
export class ImapProvider implements EmailFetchProvider {
  async verifyConnection(credentials: EmailAccountCredentials): Promise<void> {
    const client = this.buildClient(credentials);
    try {
      await client.connect();
    } catch (err) {
      throw this.normalizeError(err, 'connection_failed');
    }
    await client.logout();
  }

  async fetchMessagesSince(
    credentials: EmailAccountCredentials,
    sinceUid: number | null,
    firstSyncLimit: number,
  ): Promise<FetchedEmail[]> {
    const client = this.buildClient(credentials);
    try {
      await client.connect();
    } catch (err) {
      throw this.normalizeError(err, 'connection_failed');
    }

    try {
      const lock = await client.getMailboxLock('INBOX');
      try {
        const mailbox = client.mailbox;
        if (!mailbox || mailbox.exists === 0) {
          return [];
        }

        let range: string;
        let rangeIsUid: boolean;
        if (sinceUid === null) {
          // First sync: only the most recent `firstSyncLimit` messages by
          // sequence number, not the whole mailbox history — see
          // EmailAccount.lastSyncedUid's class comment in schema.prisma.
          const startSeq = Math.max(1, mailbox.exists - firstSyncLimit + 1);
          range = `${startSeq}:*`;
          rangeIsUid = false;
        } else {
          // `uidNext` is the UID that would be assigned to the NEXT
          // message. If our cursor has already caught up to it, there is
          // nothing new — skip the fetch entirely rather than issuing
          // "sinceUid+1:*", which IMAP servers special-case to still
          // return the highest-UID message even when sinceUid+1 exceeds
          // every real UID (RFC 3501's "*" wraparound behavior).
          if (sinceUid + 1 >= mailbox.uidNext) {
            return [];
          }
          range = `${sinceUid + 1}:*`;
          rangeIsUid = true;
        }

        const fetched = await client.fetchAll(
          range,
          { uid: true, source: true, internalDate: true },
          rangeIsUid ? { uid: true } : undefined,
        );

        const results: FetchedEmail[] = [];
        for (const message of fetched) {
          if (!message.source) {
            continue;
          }
          const parsed = await simpleParser(message.source);
          results.push(
            this.toFetchedEmail(message.uid, parsed, message.internalDate),
          );
        }
        return results;
      } finally {
        lock.release();
      }
    } catch (err) {
      if (err instanceof EmailProviderError) {
        throw err;
      }
      throw this.normalizeError(err, 'sync_failed');
    } finally {
      await client.logout();
    }
  }

  private toFetchedEmail(
    uid: number,
    parsed: ParsedMail,
    internalDate: Date | string | undefined,
  ): FetchedEmail {
    const from = parsed.from?.value[0];
    return {
      uid,
      // A synthetic fallback keeps the (emailAccountId, messageId)
      // uniqueness constraint satisfiable even for the rare malformed
      // message with no Message-ID header.
      messageId: parsed.messageId ?? `<synthetic-uid-${uid}@imap>`,
      inReplyTo: parsed.inReplyTo ?? null,
      from: from
        ? { name: from.name || null, address: from.address ?? '' }
        : null,
      to: this.flattenAddresses(parsed.to),
      cc: this.flattenAddresses(parsed.cc),
      bcc: this.flattenAddresses(parsed.bcc),
      subject: parsed.subject ?? '(no subject)',
      bodyText: parsed.text ?? null,
      bodyHtml: typeof parsed.html === 'string' ? parsed.html : null,
      sentAt:
        parsed.date ?? (internalDate ? new Date(internalDate) : new Date()),
      attachments: parsed.attachments.map((attachment) => ({
        filename: attachment.filename ?? 'attachment',
        contentType: attachment.contentType,
        sizeBytes: attachment.size,
      })),
    };
  }

  private flattenAddresses(
    value: AddressObject | AddressObject[] | undefined,
  ): FetchedEmailAddress[] {
    if (!value) {
      return [];
    }
    const objects = Array.isArray(value) ? value : [value];
    return objects.flatMap((object) =>
      object.value
        .filter((address) => Boolean(address.address))
        .map((address) => ({
          name: address.name || null,
          address: address.address as string,
        })),
    );
  }

  private buildClient(credentials: EmailAccountCredentials): ImapFlow {
    return new ImapFlow({
      host: credentials.host,
      port: credentials.port,
      secure: credentials.secure,
      auth: {
        user: credentials.username,
        pass: credentials.password,
      },
      logger: false,
    });
  }

  private normalizeError(
    err: unknown,
    fallbackReason: 'connection_failed' | 'sync_failed',
  ): EmailProviderError {
    const message = err instanceof Error ? err.message : 'IMAP error.';
    const isAuthFailure = /auth|credential|invalid|login/i.test(message);
    return new EmailProviderError(
      isAuthFailure ? 'auth_failed' : fallbackReason,
      message,
      err,
    );
  }
}
