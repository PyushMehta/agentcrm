import { Injectable } from '@nestjs/common';
import { EmailAccount } from '@prisma/client';
import type { SyncEmailAccountResult } from '@agentcrm/types';
import { EmailAccountsRepository } from './repositories/email-accounts.repository';
import { EmailMessagesRepository } from './repositories/email-messages.repository';
import { EmailCredentialCipher } from './crypto/email-credential-cipher';
import { ImapProvider } from './providers/imap.provider';
import type {
  EmailAccountCredentials,
  FetchedEmail,
} from './providers/email-provider.interface';
import { EmailLinkingService } from './email-linking.service';
import { EmailProviderError } from './errors/email-provider.error';
import { buildEmailSnippet } from './formatting/email-snippet.util';

/**
 * "Manual sync" — the brief's only sync trigger (no background workers,
 * everything synchronous within one request). Owns the incremental-sync
 * cursor and the threading algorithm:
 *
 * Incremental sync: `EmailAccount.lastSyncedUid` is the IMAP UID cursor.
 * Each call fetches only messages with UID greater than the cursor (see
 * ImapProvider.fetchMessagesSince); a `null` cursor means "never synced,"
 * so the first sync fetches only a capped recent window instead of full
 * mailbox history — a deliberate performance trade-off, not an oversight.
 *
 * Threading: a message with no `inReplyTo` becomes its own thread root,
 * using its own `messageId` as `threadId`. A message WITH an `inReplyTo`
 * looks up the already-synced message matching that Message-ID (within
 * the same account) and inherits ITS `threadId` — so a whole reply chain
 * converges on one shared `threadId` even for deep nesting. If the
 * referenced parent isn't found (not yet synced, or external to this
 * account), the raw `inReplyTo` value is used directly as the `threadId`
 * — still groups replies together even without the parent present.
 */
@Injectable()
export class EmailSyncService {
  private static readonly FIRST_SYNC_LIMIT = 50;

  constructor(
    private readonly accountsRepository: EmailAccountsRepository,
    private readonly messagesRepository: EmailMessagesRepository,
    private readonly cipher: EmailCredentialCipher,
    private readonly imapProvider: ImapProvider,
    private readonly linkingService: EmailLinkingService,
  ) {}

  async sync(account: EmailAccount): Promise<SyncEmailAccountResult> {
    const credentials: EmailAccountCredentials = {
      host: account.imapHost,
      port: account.imapPort,
      secure: account.imapSecure,
      username: account.imapUsername,
      password: this.cipher.decrypt(account.imapPasswordEncrypted),
    };

    let fetched: FetchedEmail[];
    try {
      fetched = await this.imapProvider.fetchMessagesSince(
        credentials,
        account.lastSyncedUid,
        EmailSyncService.FIRST_SYNC_LIMIT,
      );
    } catch (err) {
      const reason =
        err instanceof EmailProviderError ? err.message : 'IMAP sync failed.';
      await this.accountsRepository.update(account.id, {
        status: 'ERROR',
        lastError: reason,
      });
      throw err;
    }

    let linked = 0;
    let maxUid = account.lastSyncedUid ?? 0;

    for (const email of fetched) {
      maxUid = Math.max(maxUid, email.uid);

      const existing = await this.messagesRepository.findByAccountAndMessageId(
        account.id,
        email.messageId,
      );
      if (existing) {
        // Already synced — an overlapping fetch window (e.g. the cursor
        // wasn't advanced after a partial failure) must never insert a
        // duplicate row, per @@unique([emailAccountId, messageId]).
        continue;
      }

      const threadId = await this.resolveThreadId(
        account.id,
        email.messageId,
        email.inReplyTo,
      );

      const counterpartyAddresses = [
        email.from?.address,
        ...email.to.map((address) => address.address),
      ].filter((address): address is string => Boolean(address));
      const links = await this.linkingService.resolveLinks(
        account.organizationId,
        counterpartyAddresses,
      );
      if (links.contactId || links.companyId) {
        linked += 1;
      }

      await this.messagesRepository.create({
        organizationId: account.organizationId,
        emailAccountId: account.id,
        contactId: links.contactId,
        companyId: links.companyId,
        messageId: email.messageId,
        inReplyTo: email.inReplyTo,
        threadId,
        uid: email.uid,
        direction: 'INBOUND',
        status: 'RECEIVED',
        fromAddress: email.from?.address ?? '',
        fromName: email.from?.name ?? null,
        toAddresses: email.to.map((address) => address.address),
        ccAddresses: email.cc.map((address) => address.address),
        bccAddresses: email.bcc.map((address) => address.address),
        subject: email.subject,
        bodyText: email.bodyText,
        bodyHtml: email.bodyHtml,
        snippet: buildEmailSnippet(email.bodyText, email.bodyHtml),
        sentAt: email.sentAt,
        attachments: email.attachments,
      });
    }

    await this.accountsRepository.update(account.id, {
      status: 'CONNECTED',
      lastError: null,
      lastSyncedUid: maxUid,
      lastSyncedAt: new Date(),
    });

    return { fetched: fetched.length, linked };
  }

  private async resolveThreadId(
    emailAccountId: string,
    messageId: string,
    inReplyTo: string | null,
  ): Promise<string> {
    if (!inReplyTo) {
      return messageId;
    }
    const parent = await this.messagesRepository.findThreadIdByMessageId(
      emailAccountId,
      inReplyTo,
    );
    return parent?.threadId ?? inReplyTo;
  }
}
