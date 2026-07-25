import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EmailAccount } from '@prisma/client';
import {
  EmailMessagesRepository,
  EmailMessageWithRelations,
} from './repositories/email-messages.repository';
import { EmailCredentialCipher } from './crypto/email-credential-cipher';
import { SmtpProvider } from './providers/smtp.provider';
import { EmailLinkingService } from './email-linking.service';
import { buildEmailSnippet } from './formatting/email-snippet.util';
import { SendEmailDto } from './dto/send-email.dto';

/**
 * Sends an email through the connected account's SMTP credentials and
 * saves it into `EmailMessage` — the brief's "Send email" + "Save sent
 * email" features, kept together here since a sent message is never
 * meaningfully "sent but not saved." A failed send is saved too, with
 * `status: FAILED`, so a failed attempt is visible in Email History
 * instead of silently vanishing — the FAILED value exists in the schema
 * specifically for this.
 */
@Injectable()
export class EmailSendService {
  constructor(
    private readonly messagesRepository: EmailMessagesRepository,
    private readonly cipher: EmailCredentialCipher,
    private readonly smtpProvider: SmtpProvider,
    private readonly linkingService: EmailLinkingService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async send(
    account: EmailAccount,
    dto: SendEmailDto,
  ): Promise<EmailMessageWithRelations> {
    const credentials = {
      host: account.smtpHost,
      port: account.smtpPort,
      secure: account.smtpSecure,
      username: account.smtpUsername,
      password: this.cipher.decrypt(account.smtpPasswordEncrypted),
    };

    const threadId = await this.resolveOutgoingThreadId(
      account.id,
      dto.inReplyToMessageId,
    );

    const links = await this.linkingService.resolveLinks(
      account.organizationId,
      [...dto.to, ...(dto.cc ?? [])],
    );

    try {
      const result = await this.smtpProvider.send(credentials, {
        fromAddress: account.emailAddress,
        fromName: account.displayName ?? undefined,
        to: dto.to,
        cc: dto.cc,
        bcc: dto.bcc,
        subject: dto.subject,
        bodyText: dto.bodyText,
        bodyHtml: dto.bodyHtml,
        inReplyTo: dto.inReplyToMessageId,
      });

      const created = await this.messagesRepository.create({
        organizationId: account.organizationId,
        emailAccountId: account.id,
        contactId: links.contactId,
        companyId: links.companyId,
        messageId: result.messageId,
        inReplyTo: dto.inReplyToMessageId ?? null,
        // A brand-new (non-reply) message is the root of its own thread —
        // its own Message-ID becomes the threadId, same rule as
        // EmailSyncService.resolveThreadId for an inbound message with no
        // In-Reply-To.
        threadId: threadId ?? result.messageId,
        uid: null,
        direction: 'OUTBOUND',
        status: 'SENT',
        fromAddress: account.emailAddress,
        fromName: account.displayName,
        toAddresses: dto.to,
        ccAddresses: dto.cc ?? [],
        bccAddresses: dto.bcc ?? [],
        subject: dto.subject,
        bodyText: dto.bodyText,
        bodyHtml: dto.bodyHtml,
        snippet: buildEmailSnippet(dto.bodyText ?? null, dto.bodyHtml ?? null),
        sentAt: result.sentAt,
        attachments: [],
      });

      await this.notifyEmailSent(
        account.organizationId,
        account.userId,
        created.id,
        dto.to[0] ?? 'unknown recipient',
        dto.subject,
      );

      return created;
    } catch (err) {
      await this.messagesRepository.create({
        organizationId: account.organizationId,
        emailAccountId: account.id,
        contactId: links.contactId,
        companyId: links.companyId,
        // Synthetic — a failed send never receives a real Message-ID from
        // the SMTP server, but the unique constraint still needs a value.
        messageId: `<failed-${randomUUID()}@agentcrm.local>`,
        inReplyTo: dto.inReplyToMessageId ?? null,
        threadId: threadId ?? `<failed-${randomUUID()}@agentcrm.local>`,
        uid: null,
        direction: 'OUTBOUND',
        status: 'FAILED',
        fromAddress: account.emailAddress,
        fromName: account.displayName,
        toAddresses: dto.to,
        ccAddresses: dto.cc ?? [],
        bccAddresses: dto.bcc ?? [],
        subject: dto.subject,
        bodyText: dto.bodyText,
        bodyHtml: dto.bodyHtml,
        snippet: buildEmailSnippet(dto.bodyText ?? null, dto.bodyHtml ?? null),
        sentAt: new Date(),
        attachments: [],
      });
      throw err;
    }
  }

  private async resolveOutgoingThreadId(
    emailAccountId: string,
    inReplyToMessageId: string | undefined,
  ): Promise<string | null> {
    if (!inReplyToMessageId) {
      return null;
    }
    const parent = await this.messagesRepository.findThreadIdByMessageId(
      emailAccountId,
      inReplyToMessageId,
    );
    return parent?.threadId ?? inReplyToMessageId;
  }

  /** Sprint 14 — fired only on a real successful send (never for the
   * `FAILED` branch above — the brief names "Email sync failed" as a
   * notification source, not "Email send failed," and the failed
   * message is already visible in the Inbox itself). Never allowed to
   * throw back into the caller — same "notification failures must never
   * break a real feature" rule every other `emitWorkflowEvent`-shaped
   * method in this codebase follows. */
  private async notifyEmailSent(
    organizationId: string,
    userId: string,
    messageId: string,
    toAddress: string,
    subject: string,
  ): Promise<void> {
    try {
      await this.eventEmitter.emitAsync('EMAIL_SENT', {
        organizationId,
        userId,
        event: 'EMAIL_SENT',
        entityType: 'emailMessage',
        entityId: messageId,
        context: { toAddress, subject },
      });
    } catch {
      // Swallowed deliberately — see this method's doc comment.
    }
  }
}
