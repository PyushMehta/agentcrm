import { Injectable } from '@nestjs/common';
import { EmailDirection, EmailMessageStatus, Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

const EMAIL_MESSAGE_INCLUDE = {
  contact: true,
  company: true,
  attachments: true,
} satisfies Prisma.EmailMessageInclude;

export type EmailMessageWithRelations = Prisma.EmailMessageGetPayload<{
  include: typeof EMAIL_MESSAGE_INCLUDE;
}>;

export interface CreateEmailMessageAttachmentData {
  filename: string;
  contentType: string;
  sizeBytes: number;
}

export interface CreateEmailMessageData {
  organizationId: string;
  emailAccountId: string;
  contactId?: string | null;
  companyId?: string | null;
  messageId: string;
  inReplyTo?: string | null;
  threadId: string;
  uid?: number | null;
  direction: EmailDirection;
  status: EmailMessageStatus;
  fromAddress: string;
  fromName?: string | null;
  toAddresses: string[];
  ccAddresses: string[];
  bccAddresses: string[];
  subject: string;
  bodyText?: string | null;
  bodyHtml?: string | null;
  snippet?: string | null;
  sentAt: Date;
  attachments: CreateEmailMessageAttachmentData[];
}

export interface EmailMessageFilters {
  search?: string;
  emailAccountId?: string;
  contactId?: string;
  companyId?: string;
  threadId?: string;
  direction?: EmailDirection;
}

export interface EmailMessageSort {
  order: 'asc' | 'desc';
}

/**
 * The only class permitted to query the `email_messages` /
 * `email_attachments` tables — see docs/04_ARCHITECTURE.md §4
 * (Repositories). Every method requires `organizationId` and applies it
 * in the WHERE clause itself — see docs/02_DATABASE.md §4.
 */
@Injectable()
export class EmailMessagesRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    filters: EmailMessageFilters,
  ): Prisma.EmailMessageWhereInput {
    const where: Prisma.EmailMessageWhereInput = { organizationId };

    if (filters.emailAccountId) {
      where.emailAccountId = filters.emailAccountId;
    }
    if (filters.contactId) {
      where.contactId = filters.contactId;
    }
    if (filters.companyId) {
      where.companyId = filters.companyId;
    }
    if (filters.threadId) {
      where.threadId = filters.threadId;
    }
    if (filters.direction) {
      where.direction = filters.direction;
    }
    if (filters.search) {
      const contains = {
        contains: filters.search,
        mode: 'insensitive',
      } as const;
      where.OR = [
        { subject: contains },
        { fromAddress: contains },
        { bodyText: contains },
      ];
    }

    return where;
  }

  async create(
    data: CreateEmailMessageData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailMessageWithRelations> {
    return client.emailMessage.create({
      data: {
        organizationId: data.organizationId,
        emailAccountId: data.emailAccountId,
        contactId: data.contactId,
        companyId: data.companyId,
        messageId: data.messageId,
        inReplyTo: data.inReplyTo,
        threadId: data.threadId,
        uid: data.uid,
        direction: data.direction,
        status: data.status,
        fromAddress: data.fromAddress,
        fromName: data.fromName,
        toAddresses: data.toAddresses,
        ccAddresses: data.ccAddresses,
        bccAddresses: data.bccAddresses,
        subject: data.subject,
        bodyText: data.bodyText,
        bodyHtml: data.bodyHtml,
        snippet: data.snippet,
        sentAt: data.sentAt,
        attachments: {
          create: data.attachments.map((attachment) => ({
            filename: attachment.filename,
            contentType: attachment.contentType,
            sizeBytes: attachment.sizeBytes,
          })),
        },
      },
      include: EMAIL_MESSAGE_INCLUDE,
    });
  }

  /** Dedup check during sync — see EmailSyncService: a repeated/overlapping
   * IMAP fetch must never insert the same message twice. */
  findByAccountAndMessageId(
    emailAccountId: string,
    messageId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ id: string } | null> {
    return client.emailMessage.findUnique({
      where: { emailAccountId_messageId: { emailAccountId, messageId } },
      select: { id: true },
    });
  }

  /** Resolves an `inReplyTo` Message-ID header to the `threadId` of the
   * message it references, within the same account — see
   * EmailSyncService's threading algorithm. */
  findThreadIdByMessageId(
    emailAccountId: string,
    messageId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ threadId: string } | null> {
    return client.emailMessage.findUnique({
      where: { emailAccountId_messageId: { emailAccountId, messageId } },
      select: { threadId: true },
    });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailMessageWithRelations | null> {
    return client.emailMessage.findFirst({
      where: { id, organizationId },
      include: EMAIL_MESSAGE_INCLUDE,
    });
  }

  async findManyPaginated(
    organizationId: string,
    filters: EmailMessageFilters,
    sort: EmailMessageSort,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: EmailMessageWithRelations[]; total: number }> {
    const where = this.buildWhere(organizationId, filters);

    const [items, total] = await Promise.all([
      client.emailMessage.findMany({
        where,
        include: EMAIL_MESSAGE_INCLUDE,
        orderBy: { sentAt: sort.order },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.emailMessage.count({ where }),
    ]);

    return { items, total };
  }

  /** All messages in one thread, oldest first — see the Thread viewer /
   * GET /email/messages/:id/thread. */
  findByThreadId(
    organizationId: string,
    threadId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailMessageWithRelations[]> {
    return client.emailMessage.findMany({
      where: { organizationId, threadId },
      include: EMAIL_MESSAGE_INCLUDE,
      orderBy: { sentAt: 'asc' },
    });
  }

  /** Backs the Contact/Company page's Email History widget — most recent
   * first, capped by the caller. */
  findRecentByContact(
    organizationId: string,
    contactId: string,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailMessageWithRelations[]> {
    return client.emailMessage.findMany({
      where: { organizationId, contactId },
      include: EMAIL_MESSAGE_INCLUDE,
      orderBy: { sentAt: 'desc' },
      take: limit,
    });
  }

  findRecentByCompany(
    organizationId: string,
    companyId: string,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailMessageWithRelations[]> {
    return client.emailMessage.findMany({
      where: { organizationId, companyId },
      include: EMAIL_MESSAGE_INCLUDE,
      orderBy: { sentAt: 'desc' },
      take: limit,
    });
  }

  /** Sprint 18 (Duplicate Detection & Merge) — bulk-repoints every
   * EmailMessage's `contactId`/`companyId` from the record being merged
   * away to the one it's merged into (the auto-linking Sprint 13's
   * `EmailLinkingService` originally set). */
  async reassignReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY',
    sourceId: string,
    targetId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<number> {
    const column = entityType === 'CONTACT' ? 'contactId' : 'companyId';
    const result = await client.emailMessage.updateMany({
      where: { organizationId, [column]: sourceId },
      data: { [column]: targetId },
    });
    return result.count;
  }

  /** Sprint 18 — the read-only count behind a merge preview's "N
   * emails affected." */
  countReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY',
    sourceId: string,
  ): Promise<number> {
    const column = entityType === 'CONTACT' ? 'contactId' : 'companyId';
    return this.prisma.emailMessage.count({
      where: { organizationId, [column]: sourceId },
    });
  }
}
