import type { Deal as DealShape } from '@agentcrm/types';
import type { DealWithRelations } from '../deals.repository';

/**
 * Shapes a Deal for the wire, matching the `Deal` interface shared with
 * the frontend via @agentcrm/types — same pattern as every prior
 * sprint's ResponseDto. `value` is converted from Prisma's `bigint` to a
 * decimal string here (JSON has no BigInt type — see
 * packages/types/src/deals.ts for why a string, not a number), same
 * treatment as Sprint 3's Company.annualRevenue.
 */
export class DealResponseDto implements DealShape {
  id!: string;
  pipelineId!: string;
  stageId!: string;
  companyId!: string | null;
  company!: DealShape['company'];
  primaryContactId!: string | null;
  primaryContact!: DealShape['primaryContact'];
  ownerId!: string;
  owner!: { id: string; name: string };
  name!: string;
  description!: string | null;
  value!: string | null;
  currency!: string | null;
  probability!: number | null;
  expectedCloseDate!: string | null;
  status!: DealShape['status'];
  priority!: DealShape['priority'];
  wonAt!: string | null;
  lostAt!: string | null;
  closedReason!: string | null;
  metadata!: Record<string, unknown> | null;
  tags!: string[];
  createdBy!: { id: string; name: string };
  customFields!: Record<string, unknown> | null;
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(deal: DealWithRelations): DealResponseDto {
    const dto = new DealResponseDto();
    dto.id = deal.id;
    dto.pipelineId = deal.pipelineId;
    dto.stageId = deal.stageId;
    dto.companyId = deal.companyId;
    dto.company = deal.company
      ? {
          id: deal.company.id,
          name: deal.company.name,
          domain: deal.company.domain,
          industry: deal.company.industry,
        }
      : null;
    dto.primaryContactId = deal.primaryContactId;
    dto.primaryContact = deal.primaryContact
      ? {
          id: deal.primaryContact.id,
          firstName: deal.primaryContact.firstName,
          lastName: deal.primaryContact.lastName,
          email: deal.primaryContact.email,
        }
      : null;
    dto.ownerId = deal.ownerId;
    dto.owner = { id: deal.owner.id, name: deal.owner.name };
    dto.name = deal.name;
    dto.description = deal.description;
    dto.value = deal.value === null ? null : deal.value.toString();
    dto.currency = deal.currency;
    dto.probability = deal.probability;
    dto.expectedCloseDate = deal.expectedCloseDate
      ? deal.expectedCloseDate.toISOString()
      : null;
    dto.status = deal.status;
    dto.priority = deal.priority;
    dto.wonAt = deal.wonAt ? deal.wonAt.toISOString() : null;
    dto.lostAt = deal.lostAt ? deal.lostAt.toISOString() : null;
    dto.closedReason = deal.closedReason;
    dto.metadata = (deal.metadata as Record<string, unknown> | null) ?? null;
    dto.tags = deal.tags.map((assignment) => assignment.tag.name);
    dto.createdBy = { id: deal.createdBy.id, name: deal.createdBy.name };
    dto.customFields =
      (deal.customFields as Record<string, unknown> | null) ?? null;
    dto.createdAt = deal.createdAt.toISOString();
    dto.updatedAt = deal.updatedAt.toISOString();
    return dto;
  }
}
