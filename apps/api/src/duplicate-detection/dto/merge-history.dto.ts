import type { MergeHistoryRecord } from '@agentcrm/types';
import type { MergeHistory, User } from '@prisma/client';

export type MergeHistoryWithRelations = MergeHistory & { mergedBy: User };

export class MergeHistoryResponseDto implements MergeHistoryRecord {
  id!: string;
  entityType!: MergeHistoryRecord['entityType'];
  sourceId!: string;
  targetId!: string;
  mergedBy!: { id: string; name: string };
  fieldsKept!: MergeHistoryRecord['fieldsKept'];
  fieldsDiscarded!: MergeHistoryRecord['fieldsDiscarded'];
  status!: MergeHistoryRecord['status'];
  error!: string | null;
  createdAt!: string;

  static fromEntity(
    entity: MergeHistoryWithRelations,
  ): MergeHistoryResponseDto {
    const dto = new MergeHistoryResponseDto();
    dto.id = entity.id;
    dto.entityType = entity.entityType;
    dto.sourceId = entity.sourceId;
    dto.targetId = entity.targetId;
    dto.mergedBy = { id: entity.mergedBy.id, name: entity.mergedBy.name };
    dto.fieldsKept =
      entity.fieldsKept as unknown as MergeHistoryRecord['fieldsKept'];
    dto.fieldsDiscarded =
      (entity.fieldsDiscarded as unknown as MergeHistoryRecord['fieldsDiscarded']) ??
      null;
    dto.status = entity.status;
    dto.error = entity.error;
    dto.createdAt = entity.createdAt.toISOString();
    return dto;
  }
}
