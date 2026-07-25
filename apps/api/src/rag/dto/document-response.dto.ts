import type {
  Document as DocumentShape,
  DocumentSummary as DocumentSummaryShape,
} from '@agentcrm/types';
import type { DocumentWithRelations } from '../repositories/documents.repository';

/**
 * List-row shape — matches `GET /documents`. Deliberately excludes
 * `content` (the full extracted text can be large) to keep list
 * responses light; see `DocumentResponseDto` for the detail shape.
 */
export class DocumentSummaryResponseDto implements DocumentSummaryShape {
  id!: string;
  title!: string;
  fileName!: string;
  mimeType!: string;
  fileSizeBytes!: number;
  status!: DocumentSummaryShape['status'];
  chunkCount!: number;
  errorMessage!: string | null;
  uploadedBy!: { id: string; name: string };
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(
    document: DocumentWithRelations,
  ): DocumentSummaryResponseDto {
    const dto = new DocumentSummaryResponseDto();
    dto.id = document.id;
    dto.title = document.title;
    dto.fileName = document.fileName;
    dto.mimeType = document.mimeType;
    dto.fileSizeBytes = document.fileSizeBytes;
    dto.status = document.status;
    dto.chunkCount = document.chunkCount;
    dto.errorMessage = document.errorMessage;
    dto.uploadedBy = {
      id: document.uploadedBy.id,
      name: document.uploadedBy.name,
    };
    dto.createdAt = document.createdAt.toISOString();
    dto.updatedAt = document.updatedAt.toISOString();
    return dto;
  }
}

/** Detail shape — `GET /documents/:id`, `POST /documents/upload`, `POST /documents/:id/reindex` — adds the full extracted text. */
export class DocumentResponseDto
  extends DocumentSummaryResponseDto
  implements DocumentShape
{
  content!: string;

  static override fromEntity(
    document: DocumentWithRelations,
  ): DocumentResponseDto {
    const summary = DocumentSummaryResponseDto.fromEntity(document);
    const dto = new DocumentResponseDto();
    Object.assign(dto, summary);
    dto.content = document.content;
    return dto;
  }
}
