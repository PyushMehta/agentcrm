import type { Contact as ContactShape } from '@agentcrm/types';
import { Company, Contact, ContactTag, Tag, User } from '@prisma/client';

type ContactWithRelations = Contact & {
  createdBy: User;
  company: Company | null;
  tags: (ContactTag & { tag: Tag })[];
};

/**
 * Shapes a Contact for the wire, matching the `Contact` interface shared
 * with the frontend via @agentcrm/types. Never returns the raw Prisma
 * entity or its join rows directly — `implements ContactShape` is what
 * keeps this class honest to that shared contract at compile time.
 *
 * Sprint 3: `companyName` (a free-text field) has been replaced by
 * `companyId` + an embedded `company` summary, sourced from the real
 * Company relation instead of a string that could drift.
 */
export class ContactResponseDto implements ContactShape {
  id!: string;
  firstName!: string;
  lastName!: string;
  email!: string | null;
  phone!: string | null;
  companyId!: string | null;
  company!: ContactShape['company'];
  jobTitle!: string | null;
  status!: ContactShape['status'];
  source!: ContactShape['source'];
  notes!: string | null;
  website!: string | null;
  linkedin!: string | null;
  timezone!: string | null;
  tags!: string[];
  createdBy!: { id: string; name: string };
  leadScore!: number | null;
  convertedAt!: string | null;
  customFields!: Record<string, unknown> | null;
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(contact: ContactWithRelations): ContactResponseDto {
    const dto = new ContactResponseDto();
    dto.id = contact.id;
    dto.firstName = contact.firstName;
    dto.lastName = contact.lastName;
    dto.email = contact.email;
    dto.phone = contact.phone;
    dto.companyId = contact.companyId;
    dto.company = contact.company
      ? {
          id: contact.company.id,
          name: contact.company.name,
          domain: contact.company.domain,
          industry: contact.company.industry,
        }
      : null;
    dto.jobTitle = contact.jobTitle;
    dto.status = contact.status;
    dto.source = contact.source;
    dto.notes = contact.notes;
    dto.website = contact.website;
    dto.linkedin = contact.linkedin;
    dto.timezone = contact.timezone;
    dto.tags = contact.tags.map((contactTag) => contactTag.tag.name);
    dto.createdBy = { id: contact.createdBy.id, name: contact.createdBy.name };
    dto.leadScore = contact.leadScore;
    dto.convertedAt = contact.convertedAt?.toISOString() ?? null;
    dto.customFields =
      (contact.customFields as Record<string, unknown> | null) ?? null;
    dto.createdAt = contact.createdAt.toISOString();
    dto.updatedAt = contact.updatedAt.toISOString();
    return dto;
  }
}
