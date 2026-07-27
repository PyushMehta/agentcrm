import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EmailAccount } from '@prisma/client';
import type { SyncEmailAccountResult } from '@agentcrm/types';
import type { PrismaTransactionClient } from '../prisma/prisma.service';
import { EmailAccountsRepository } from './repositories/email-accounts.repository';
import { EmailMessagesRepository } from './repositories/email-messages.repository';
import { EmailCredentialCipher } from './crypto/email-credential-cipher';
import { SmtpProvider } from './providers/smtp.provider';
import { ImapProvider } from './providers/imap.provider';
import { EmailSyncService } from './email-sync.service';
import { EmailSendService } from './email-send.service';
import { EmailProviderError } from './errors/email-provider.error';
import { ConnectEmailAccountDto } from './dto/connect-account.dto';
import { SendEmailDto } from './dto/send-email.dto';
import { QueryEmailMessagesDto } from './dto/query-messages.dto';
import { EmailAccountResponseDto } from './dto/email-account-response.dto';
import { EmailMessageResponseDto } from './dto/email-message-response.dto';
import { PaginatedEmailMessagesResponseDto } from './dto/paginated-email-messages-response.dto';
import type { EmailMessageFilters } from './repositories/email-messages.repository';

/**
 * Thin orchestrator for account lifecycle (connect/disconnect/list) and
 * message reads (list/search/get/thread) — sync and send are delegated to
 * EmailSyncService/EmailSendService, matching the brief's suggested file
 * split. EmailController depends on this service alone; nothing outside
 * this module touches the other Email services directly.
 *
 * Every method takes `organizationId` (and, for account operations,
 * `userId` — an EmailAccount is private to the User who connected it, see
 * EmailAccountsRepository) explicitly from the authenticated request
 * context, never trusted from anywhere else — same posture as every other
 * Service in this codebase.
 */
@Injectable()
export class EmailService {
  constructor(
    private readonly accountsRepository: EmailAccountsRepository,
    private readonly messagesRepository: EmailMessagesRepository,
    private readonly cipher: EmailCredentialCipher,
    private readonly smtpProvider: SmtpProvider,
    private readonly imapProvider: ImapProvider,
    private readonly syncService: EmailSyncService,
    private readonly sendService: EmailSendService,
  ) {}

  async connectAccount(
    organizationId: string,
    userId: string,
    dto: ConnectEmailAccountDto,
  ): Promise<EmailAccountResponseDto> {
    const smtpSecure = dto.smtpSecure ?? true;
    const imapSecure = dto.imapSecure ?? true;

    try {
      await this.smtpProvider.verifyConnection({
        host: dto.smtpHost,
        port: dto.smtpPort,
        secure: smtpSecure,
        username: dto.smtpUsername,
        password: dto.smtpPassword,
      });
      await this.imapProvider.verifyConnection({
        host: dto.imapHost,
        port: dto.imapPort,
        secure: imapSecure,
        username: dto.imapUsername,
        password: dto.imapPassword,
      });
    } catch (err) {
      const message =
        err instanceof EmailProviderError
          ? err.message
          : 'Could not connect to the mail server.';
      throw new BadRequestException(`Could not connect: ${message}`);
    }

    const existing = await this.accountsRepository.findByEmailAddress(
      organizationId,
      dto.emailAddress,
    );
    // Only an existing, currently-connected (not soft-deleted) row counts
    // as "already connected by someone else" — a disconnected row at this
    // address is free to be reclaimed, by the same or a different user
    // (see the revival branch below).
    if (existing && existing.deletedAt === null && existing.userId !== userId) {
      throw new ConflictException(
        `${dto.emailAddress} is already connected by another user in this organization.`,
      );
    }

    const credentialFields = {
      displayName: dto.displayName,
      smtpHost: dto.smtpHost,
      smtpPort: dto.smtpPort,
      smtpSecure,
      smtpUsername: dto.smtpUsername,
      smtpPasswordEncrypted: this.cipher.encrypt(dto.smtpPassword),
      imapHost: dto.imapHost,
      imapPort: dto.imapPort,
      imapSecure,
      imapUsername: dto.imapUsername,
      imapPasswordEncrypted: this.cipher.encrypt(dto.imapPassword),
    };

    const account = existing
      ? await this.accountsRepository.update(existing.id, {
          ...credentialFields,
          userId,
          status: 'CONNECTED',
          lastError: null,
          // Reconnecting may point at a different mail server — IMAP UIDs
          // are only meaningful within one server's mailbox, so the sync
          // cursor is reset rather than assumed to still apply.
          lastSyncedUid: null,
          // Revives a previously-disconnected row at this address (see
          // EmailAccountsRepository.findByEmailAddress) rather than
          // attempting a second INSERT, which would violate
          // @@unique([organizationId, emailAddress]).
          deletedAt: null,
        })
      : await this.accountsRepository.create({
          organizationId,
          userId,
          emailAddress: dto.emailAddress,
          ...credentialFields,
        });

    return EmailAccountResponseDto.fromEntity(account);
  }

  async listAccounts(
    organizationId: string,
    userId: string,
  ): Promise<EmailAccountResponseDto[]> {
    const accounts = await this.accountsRepository.findAllByUser(
      organizationId,
      userId,
    );
    return accounts.map((account) =>
      EmailAccountResponseDto.fromEntity(account),
    );
  }

  async disconnectAccount(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    await this.getOwnedAccount(id, organizationId, userId);
    await this.accountsRepository.softDelete(id);
  }

  async syncAccount(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<SyncEmailAccountResult> {
    const account = await this.getOwnedAccount(id, organizationId, userId);
    try {
      return await this.syncService.sync(account);
    } catch (err) {
      // EmailSyncService has already recorded the failure on the account
      // (status: ERROR, lastError) before rethrowing — this just gives
      // the caller a proper HTTP status instead of a raw 500.
      throw new BadGatewayException(
        err instanceof EmailProviderError
          ? err.message
          : 'Failed to sync mailbox.',
      );
    }
  }

  async sendEmail(
    id: string,
    organizationId: string,
    userId: string,
    dto: SendEmailDto,
  ): Promise<EmailMessageResponseDto> {
    const account = await this.getOwnedAccount(id, organizationId, userId);
    try {
      const message = await this.sendService.send(account, dto);
      return EmailMessageResponseDto.fromEntity(message);
    } catch (err) {
      // EmailSendService has already saved a FAILED EmailMessage before
      // rethrowing — same "surface a proper status" reasoning as sync.
      throw new BadGatewayException(
        err instanceof EmailProviderError
          ? err.message
          : 'Failed to send email.',
      );
    }
  }

  async findMessages(
    organizationId: string,
    query: QueryEmailMessagesDto,
  ): Promise<PaginatedEmailMessagesResponseDto> {
    const filters: EmailMessageFilters = {
      search: query.search,
      emailAccountId: query.emailAccountId,
      contactId: query.contactId,
      companyId: query.companyId,
      threadId: query.threadId,
      direction: query.direction,
    };

    const { items, total } = await this.messagesRepository.findManyPaginated(
      organizationId,
      filters,
      { order: query.sortOrder },
      query.page,
      query.limit,
    );

    return PaginatedEmailMessagesResponseDto.build(
      items.map((item) => EmailMessageResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async findMessage(
    id: string,
    organizationId: string,
  ): Promise<EmailMessageResponseDto> {
    const message = await this.messagesRepository.findById(id, organizationId);
    if (!message) {
      throw new NotFoundException(`Email message ${id} was not found.`);
    }
    return EmailMessageResponseDto.fromEntity(message);
  }

  /** Every message sharing `message.threadId`, oldest first — backs the
   * Thread viewer. */
  async findThread(
    id: string,
    organizationId: string,
  ): Promise<EmailMessageResponseDto[]> {
    const message = await this.messagesRepository.findById(id, organizationId);
    if (!message) {
      throw new NotFoundException(`Email message ${id} was not found.`);
    }
    const thread = await this.messagesRepository.findByThreadId(
      organizationId,
      message.threadId,
    );
    return thread.map((item) => EmailMessageResponseDto.fromEntity(item));
  }

  /** Used by ContactsController/CompaniesController's Email History
   * endpoints (see EmailModule export) — the most recent messages linked
   * to one Contact or Company, capped by `limit`. */
  async findRecentByContact(
    organizationId: string,
    contactId: string,
    limit: number,
  ): Promise<EmailMessageResponseDto[]> {
    const messages = await this.messagesRepository.findRecentByContact(
      organizationId,
      contactId,
      limit,
    );
    return messages.map((item) => EmailMessageResponseDto.fromEntity(item));
  }

  async findRecentByCompany(
    organizationId: string,
    companyId: string,
    limit: number,
  ): Promise<EmailMessageResponseDto[]> {
    const messages = await this.messagesRepository.findRecentByCompany(
      organizationId,
      companyId,
      limit,
    );
    return messages.map((item) => EmailMessageResponseDto.fromEntity(item));
  }

  /** Used by MergeService (Sprint 18) — every EmailMessage's
   * `contactId`/`companyId` is repointed from the record being merged
   * away to the one it's merged into. A bulk reassignment, not a
   * business-rule write — see `ContactsService.
   * reassignCompanyReferences`'s matching comment. */
  async reassignEntityReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY',
    sourceId: string,
    targetId: string,
    client: PrismaTransactionClient,
  ): Promise<void> {
    await this.messagesRepository.reassignReferences(
      organizationId,
      entityType,
      sourceId,
      targetId,
      client,
    );
  }

  /** Used by MergeService (Sprint 18) for a merge preview's "N emails
   * affected" count. */
  countEntityReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY',
    sourceId: string,
  ): Promise<number> {
    return this.messagesRepository.countReferences(
      organizationId,
      entityType,
      sourceId,
    );
  }

  private async getOwnedAccount(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<EmailAccount> {
    const account = await this.accountsRepository.findById(id, organizationId);
    if (!account || account.userId !== userId) {
      throw new NotFoundException(`Email account ${id} was not found.`);
    }
    return account;
  }
}
