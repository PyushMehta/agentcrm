import type { FieldMapping } from '@prisma/client';
import type { FieldMappingRecord } from '@agentcrm/types';

export class FieldMappingResponseDto implements FieldMappingRecord {
  id!: string;
  name!: string;
  entityType!: FieldMappingRecord['entityType'];
  mapping!: Record<string, string>;
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(record: FieldMapping): FieldMappingResponseDto {
    const dto = new FieldMappingResponseDto();
    dto.id = record.id;
    dto.name = record.name;
    dto.entityType = record.entityType;
    dto.mapping = record.mapping as Record<string, string>;
    dto.createdAt = record.createdAt.toISOString();
    dto.updatedAt = record.updatedAt.toISOString();
    return dto;
  }
}
