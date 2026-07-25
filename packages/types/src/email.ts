/**
 * Email shapes shared between apps/api (Email module) and apps/web (Email
 * pages, Contact/Company Email History) — see docs/PRODUCT_STRUCTURE.md
 * §3. Same conventions as contacts.ts/companies.ts: plain types, not the
 * source of validation truth (that's apps/api's class-validator DTOs).
 *
 * Sprint 13 note: `EmailAccount` deliberately never carries a password
 * field, encrypted or otherwise — SMTP/IMAP credentials never travel over
 * the wire once written (see EmailCredentialCipher /
 * EmailAccountResponseDto). `ConnectEmailAccountInput` is the only shape
 * that ever carries a plaintext password, and only client -> server, once,
 * at connect time.
 */
import type { ContactSummary } from './contacts';
import type { CompanySummary } from './companies';
import type { SortOrder } from './common';

export const EMAIL_ACCOUNT_STATUSES = [
  'CONNECTED',
  'DISCONNECTED',
  'ERROR',
] as const;
export type EmailAccountStatus = (typeof EMAIL_ACCOUNT_STATUSES)[number];

export const EMAIL_DIRECTIONS = ['INBOUND', 'OUTBOUND'] as const;
export type EmailDirection = (typeof EMAIL_DIRECTIONS)[number];

export const EMAIL_MESSAGE_STATUSES = ['SENT', 'FAILED', 'RECEIVED'] as const;
export type EmailMessageStatus = (typeof EMAIL_MESSAGE_STATUSES)[number];

export interface EmailAccount {
  id: string;
  emailAddress: string;
  displayName: string | null;
  status: EmailAccountStatus;
  lastError: string | null;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUsername: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapUsername: string;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectEmailAccountInput {
  emailAddress: string;
  displayName?: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure?: boolean;
  smtpUsername: string;
  smtpPassword: string;
  imapHost: string;
  imapPort: number;
  imapSecure?: boolean;
  imapUsername: string;
  imapPassword: string;
}

export interface EmailAttachment {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
}

export interface EmailMessage {
  id: string;
  emailAccountId: string;
  threadId: string;
  messageId: string;
  inReplyTo: string | null;
  direction: EmailDirection;
  status: EmailMessageStatus;
  fromAddress: string;
  fromName: string | null;
  toAddresses: string[];
  ccAddresses: string[];
  bccAddresses: string[];
  subject: string;
  bodyText: string | null;
  bodyHtml: string | null;
  snippet: string | null;
  sentAt: string;
  contactId: string | null;
  contact: ContactSummary | null;
  companyId: string | null;
  company: CompanySummary | null;
  attachments: EmailAttachment[];
  createdAt: string;
}

export interface SendEmailInput {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  bodyText?: string;
  bodyHtml?: string;
  /** The `EmailMessage.messageId` this is a reply to — threads the sent
   * message onto the existing conversation. See EmailSendService. */
  inReplyToMessageId?: string;
}

export interface SyncEmailAccountResult {
  fetched: number;
  linked: number;
}

export type EmailMessageSortField = 'sentAt';

export interface EmailMessagesQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  emailAccountId?: string;
  contactId?: string;
  companyId?: string;
  threadId?: string;
  direction?: EmailDirection;
  sortOrder?: SortOrder;
}
