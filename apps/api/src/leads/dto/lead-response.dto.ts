import type { Lead as LeadShape } from '@agentcrm/types';
import type { LeadWithRelations } from '../repositories/leads.repository';

/**
 * Shapes a Contact (queried through the lead-specific lens) for the
 * wire, matching the `Lead` interface shared with the frontend via
 * @agentcrm/types. Deliberately narrower than `ContactResponseDto` —
 * see `Lead`'s own doc comment in packages/types/src/leads.ts for why
 * `notes`/`website`/`linkedin`/`timezone`/`createdBy` are omitted.
 */
export class LeadResponseDto implements LeadShape {
  id!: string;
  firstName!: string;
  lastName!: string;
  email!: string | null;
  phone!: string | null;
  status!: LeadShape['status'];
  source!: LeadShape['source'];
  leadScore!: number | null;
  convertedAt!: string | null;
  companyId!: string | null;
  company!: LeadShape['company'];
  tags!: string[];
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(lead: LeadWithRelations): LeadResponseDto {
    const dto = new LeadResponseDto();
    dto.id = lead.id;
    dto.firstName = lead.firstName;
    dto.lastName = lead.lastName;
    dto.email = lead.email;
    dto.phone = lead.phone;
    dto.status = lead.status;
    dto.source = lead.source;
    dto.leadScore = lead.leadScore;
    dto.convertedAt = lead.convertedAt?.toISOString() ?? null;
    dto.companyId = lead.companyId;
    dto.company = lead.company
      ? {
          id: lead.company.id,
          name: lead.company.name,
          domain: lead.company.domain,
          industry: lead.company.industry,
        }
      : null;
    dto.tags = lead.tags.map((leadTag) => leadTag.tag.name);
    dto.createdAt = lead.createdAt.toISOString();
    dto.updatedAt = lead.updatedAt.toISOString();
    return dto;
  }
}
