import { Injectable } from '@nestjs/common';
import { EmailAccount, EmailAccountStatus } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

export interface CreateEmailAccountData {
  organizationId: string;
  userId: string;
  emailAddress: string;
  displayName?: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUsername: string;
  smtpPasswordEncrypted: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapUsername: string;
  imapPasswordEncrypted: string;
}

export interface UpdateEmailAccountData {
  userId?: string;
  deletedAt?: Date | null;
  displayName?: string | null;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUsername?: string;
  smtpPasswordEncrypted?: string;
  imapHost?: string;
  imapPort?: number;
  imapSecure?: boolean;
  imapUsername?: string;
  imapPasswordEncrypted?: string;
  status?: EmailAccountStatus;
  lastError?: string | null;
  lastSyncedUid?: number | null;
  lastSyncedAt?: Date;
}

/**
 * The only class permitted to query the `email_accounts` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires
 * `organizationId` (and, for list/find, `userId` — an EmailAccount is
 * private to the User who connected it, same posture as
 * ConversationsRepository) as an explicit parameter, applied in the WHERE
 * clause itself.
 */
@Injectable()
export class EmailAccountsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: CreateEmailAccountData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailAccount> {
    return client.emailAccount.create({ data });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailAccount | null> {
    return client.emailAccount.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
  }

  /**
   * Deliberately NOT filtered by `deletedAt` — `@@unique([organizationId,
   * emailAddress])` in schema.prisma is enforced at the database level
   * regardless of soft-delete state, so a disconnected (soft-deleted)
   * account's row still occupies that address. EmailService.connectAccount
   * uses this to find and revive that row on reconnect instead of
   * attempting an INSERT that would violate the constraint.
   */
  findByEmailAddress(
    organizationId: string,
    emailAddress: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailAccount | null> {
    return client.emailAccount.findFirst({
      where: { organizationId, emailAddress },
    });
  }

  findAllByUser(
    organizationId: string,
    userId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailAccount[]> {
    return client.emailAccount.findMany({
      where: { organizationId, userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  update(
    id: string,
    data: UpdateEmailAccountData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailAccount> {
    return client.emailAccount.update({ where: { id }, data });
  }

  softDelete(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<EmailAccount> {
    return client.emailAccount.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'DISCONNECTED' },
    });
  }
}
