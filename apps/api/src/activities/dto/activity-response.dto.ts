import type { Activity as ActivityShape } from '@agentcrm/types';
import type { ActivityWithRelations } from '../activities.repository';

/**
 * Shapes an Activity for the wire, matching the `Activity` interface
 * shared with the frontend via @agentcrm/types — same pattern as Sprint
 * 2/3's ContactResponseDto/CompanyResponseDto. `metadata` is passed
 * through as-is (already a plain JS value once Prisma reads a `jsonb`
 * column) — see prisma/schema.prisma's Activity comment for what it's
 * reserved for.
 */
export class ActivityResponseDto implements ActivityShape {
  id!: string;
  contactId!: string | null;
  contact!: ActivityShape['contact'];
  companyId!: string | null;
  company!: ActivityShape['company'];
  dealId!: string | null;
  deal!: ActivityShape['deal'];
  parentActivityId!: string | null;
  title!: string;
  content!: string | null;
  type!: ActivityShape['type'];
  status!: ActivityShape['status'];
  visibility!: ActivityShape['visibility'];
  pinned!: boolean;
  metadata!: Record<string, unknown> | null;
  occurredAt!: string;
  mentions!: { id: string; name: string }[];
  createdBy!: { id: string; name: string };
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(activity: ActivityWithRelations): ActivityResponseDto {
    const dto = new ActivityResponseDto();
    dto.id = activity.id;
    dto.contactId = activity.contactId;
    dto.contact = activity.contact
      ? {
          id: activity.contact.id,
          firstName: activity.contact.firstName,
          lastName: activity.contact.lastName,
          email: activity.contact.email,
        }
      : null;
    dto.companyId = activity.companyId;
    dto.company = activity.company
      ? {
          id: activity.company.id,
          name: activity.company.name,
          domain: activity.company.domain,
          industry: activity.company.industry,
        }
      : null;
    dto.dealId = activity.dealId;
    dto.deal = activity.deal
      ? {
          id: activity.deal.id,
          name: activity.deal.name,
          status: activity.deal.status,
        }
      : null;
    dto.parentActivityId = activity.parentActivityId;
    dto.title = activity.title;
    dto.content = activity.content;
    dto.type = activity.type;
    dto.status = activity.status;
    dto.visibility = activity.visibility;
    dto.pinned = activity.pinned;
    dto.metadata =
      (activity.metadata as Record<string, unknown> | null) ?? null;
    dto.occurredAt = activity.occurredAt.toISOString();
    dto.mentions = activity.mentions.map((mention) => ({
      id: mention.user.id,
      name: mention.user.name,
    }));
    dto.createdBy = {
      id: activity.createdBy.id,
      name: activity.createdBy.name,
    };
    dto.createdAt = activity.createdAt.toISOString();
    dto.updatedAt = activity.updatedAt.toISOString();
    return dto;
  }
}
