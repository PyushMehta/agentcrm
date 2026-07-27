import type {
  MergeableRecord,
  MergeExecuteResult,
  MergeFieldDiff,
  MergePreviewResult,
  MergeStatus,
} from '@agentcrm/types';

export class MergePreviewResponseDto implements MergePreviewResult {
  sourceId!: string;
  targetId!: string;
  sourceRecord!: MergeableRecord;
  targetRecord!: MergeableRecord;
  mergedRecord!: MergeableRecord;
  fieldsAffected!: Record<string, MergeFieldDiff>;
  relatedRecordsImpact!: MergePreviewResult['relatedRecordsImpact'];

  static build(preview: MergePreviewResult): MergePreviewResponseDto {
    const dto = new MergePreviewResponseDto();
    Object.assign(dto, preview);
    return dto;
  }
}

export class MergeExecuteResponseDto implements MergeExecuteResult {
  mergeHistoryId!: string;
  sourceId!: string;
  targetId!: string;
  status!: MergeStatus;

  static build(result: MergeExecuteResult): MergeExecuteResponseDto {
    const dto = new MergeExecuteResponseDto();
    Object.assign(dto, result);
    return dto;
  }
}
