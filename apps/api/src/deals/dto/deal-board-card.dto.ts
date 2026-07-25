import type { DealBoardCard as DealBoardCardShape } from '@agentcrm/types';
import type { DealWithRelations } from '../deals.repository';

/**
 * The lean shape a Kanban card actually renders — deliberately smaller
 * than DealResponseDto (no description/metadata/tags/timestamps) to keep
 * `GET /pipelines/:id/board` payloads light across every Stage's Deals
 * at once. See packages/types/src/deals.ts's DealBoardCard note.
 */
export class DealBoardCardDto implements DealBoardCardShape {
  id!: string;
  stageId!: string;
  name!: string;
  company!: DealBoardCardShape['company'];
  owner!: { id: string; name: string };
  value!: string | null;
  currency!: string | null;
  priority!: DealBoardCardShape['priority'];
  expectedCloseDate!: string | null;
  status!: DealBoardCardShape['status'];

  static fromEntity(deal: DealWithRelations): DealBoardCardDto {
    const dto = new DealBoardCardDto();
    dto.id = deal.id;
    dto.stageId = deal.stageId;
    dto.name = deal.name;
    dto.company = deal.company
      ? {
          id: deal.company.id,
          name: deal.company.name,
          domain: deal.company.domain,
          industry: deal.company.industry,
        }
      : null;
    dto.owner = { id: deal.owner.id, name: deal.owner.name };
    dto.value = deal.value === null ? null : deal.value.toString();
    dto.currency = deal.currency;
    dto.priority = deal.priority;
    dto.expectedCloseDate = deal.expectedCloseDate
      ? deal.expectedCloseDate.toISOString()
      : null;
    dto.status = deal.status;
    return dto;
  }
}
