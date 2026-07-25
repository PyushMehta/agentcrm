import type { EmailMessage as EmailMessageShape } from '@agentcrm/types';
import { EmailMessageWithRelations } from '../repositories/email-messages.repository';

/**
 * Shapes an EmailMessage for the wire, matching the `EmailMessage`
 * interface shared with the frontend via @agentcrm/types — same pattern
 * as ContactResponseDto/CompanyResponseDto. `contact`/`company` are
 * embedded summaries sourced from the real relations (populated by
 * EmailLinkingService), not free-text.
 */
export class EmailMessageResponseDto implements EmailMessageShape {
  id!: string;
  emailAccountId!: string;
  threadId!: string;
  messageId!: string;
  inReplyTo!: string | null;
  direction!: EmailMessageShape['direction'];
  status!: EmailMessageShape['status'];
  fromAddress!: string;
  fromName!: string | null;
  toAddresses!: string[];
  ccAddresses!: string[];
  bccAddresses!: string[];
  subject!: string;
  bodyText!: string | null;
  bodyHtml!: string | null;
  snippet!: string | null;
  sentAt!: string;
  contactId!: string | null;
  contact!: EmailMessageShape['contact'];
  companyId!: string | null;
  company!: EmailMessageShape['company'];
  attachments!: EmailMessageShape['attachments'];
  createdAt!: string;

  static fromEntity(
    message: EmailMessageWithRelations,
  ): EmailMessageResponseDto {
    const dto = new EmailMessageResponseDto();
    dto.id = message.id;
    dto.emailAccountId = message.emailAccountId;
    dto.threadId = message.threadId;
    dto.messageId = message.messageId;
    dto.inReplyTo = message.inReplyTo;
    dto.direction = message.direction;
    dto.status = message.status;
    dto.fromAddress = message.fromAddress;
    dto.fromName = message.fromName;
    dto.toAddresses = message.toAddresses;
    dto.ccAddresses = message.ccAddresses;
    dto.bccAddresses = message.bccAddresses;
    dto.subject = message.subject;
    dto.bodyText = message.bodyText;
    dto.bodyHtml = message.bodyHtml;
    dto.snippet = message.snippet;
    dto.sentAt = message.sentAt.toISOString();
    dto.contactId = message.contactId;
    dto.contact = message.contact
      ? {
          id: message.contact.id,
          firstName: message.contact.firstName,
          lastName: message.contact.lastName,
          email: message.contact.email,
        }
      : null;
    dto.companyId = message.companyId;
    dto.company = message.company
      ? {
          id: message.company.id,
          name: message.company.name,
          domain: message.company.domain,
          industry: message.company.industry,
        }
      : null;
    dto.attachments = message.attachments.map((attachment) => ({
      id: attachment.id,
      filename: attachment.filename,
      contentType: attachment.contentType,
      sizeBytes: attachment.sizeBytes,
    }));
    dto.createdAt = message.createdAt.toISOString();
    return dto;
  }
}
