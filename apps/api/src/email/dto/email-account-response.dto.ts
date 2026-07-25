import type { EmailAccount as EmailAccountShape } from '@agentcrm/types';
import { EmailAccount } from '@prisma/client';

/**
 * Shapes an EmailAccount for the wire. Deliberately omits
 * smtpPasswordEncrypted/imapPasswordEncrypted entirely — not just
 * "encrypted at rest" but never serialized at all, per the brief's
 * "credentials never exposed; passwords never returned." `implements
 * EmailAccountShape` keeps this class honest to that shared contract at
 * compile time — there is no field on EmailAccountShape a password could
 * accidentally be assigned to.
 */
export class EmailAccountResponseDto implements EmailAccountShape {
  id!: string;
  emailAddress!: string;
  displayName!: string | null;
  status!: EmailAccountShape['status'];
  lastError!: string | null;
  smtpHost!: string;
  smtpPort!: number;
  smtpSecure!: boolean;
  smtpUsername!: string;
  imapHost!: string;
  imapPort!: number;
  imapSecure!: boolean;
  imapUsername!: string;
  lastSyncedAt!: string | null;
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(account: EmailAccount): EmailAccountResponseDto {
    const dto = new EmailAccountResponseDto();
    dto.id = account.id;
    dto.emailAddress = account.emailAddress;
    dto.displayName = account.displayName;
    dto.status = account.status;
    dto.lastError = account.lastError;
    dto.smtpHost = account.smtpHost;
    dto.smtpPort = account.smtpPort;
    dto.smtpSecure = account.smtpSecure;
    dto.smtpUsername = account.smtpUsername;
    dto.imapHost = account.imapHost;
    dto.imapPort = account.imapPort;
    dto.imapSecure = account.imapSecure;
    dto.imapUsername = account.imapUsername;
    dto.lastSyncedAt = account.lastSyncedAt?.toISOString() ?? null;
    dto.createdAt = account.createdAt.toISOString();
    dto.updatedAt = account.updatedAt.toISOString();
    return dto;
  }
}
