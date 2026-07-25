import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { extname } from 'path';
import { DocumentIngestionService } from './document-ingestion.service';
import {
  DocumentsRepository,
  type DocumentWithRelations,
} from './repositories/documents.repository';
import { DocumentChunksRepository } from './repositories/document-chunks.repository';
import {
  DocumentResponseDto,
  DocumentSummaryResponseDto,
} from './dto/document-response.dto';
import { PaginatedDocumentsResponseDto } from './dto/paginated-documents-response.dto';
import {
  DocumentChunkResponseDto,
  PaginatedDocumentChunksResponseDto,
} from './dto/document-chunk-response.dto';
import type { QueryDocumentsDto } from './dto/query-documents.dto';
import type { QueryChunksDto } from './dto/query-chunks.dto';

// "Use safe file handling for uploads" (Sprint 9 brief) — validated by
// extension, not client-supplied MIME type (browsers/clients are
// inconsistent about what they send for .md files in particular, and a
// client-declared MIME type is trivially spoofable). Text formats only:
// no PDF/DOCX parser exists in this codebase, and pulling one in just
// for this sprint would trade "keep it simple and stable" for a new,
// failure-prone dependency — a deliberate, documented scope cut (see
// README.md "RAG Knowledge Base §What's not supported").
const ALLOWED_EXTENSIONS = ['.txt', '.md', '.markdown'];
const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2MB raw upload
// Caps chunk count indirectly (~1000 chars/chunk — see ChunkingService)
// and keeps one upload's synchronous embedding batch fast, per the
// sprint's "limit chunk count and chunk size" performance requirement.
const MAX_DOCUMENT_CHARS = 200_000;
const REPLACEMENT_CHAR_RATIO_LIMIT = 0.01;

/**
 * CRUD + upload/reindex orchestration for Documents. File validation
 * and text decoding live here (not in the controller — "thin
 * controllers") and ingestion itself is delegated to
 * `DocumentIngestionService`, reused identically by `upload` and
 * `reindex` so there's exactly one chunk/embed/persist code path.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly documentsRepository: DocumentsRepository,
    private readonly documentChunksRepository: DocumentChunksRepository,
    private readonly documentIngestionService: DocumentIngestionService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async upload(
    organizationId: string,
    uploadedById: string,
    file: Express.Multer.File | undefined,
  ): Promise<DocumentResponseDto> {
    if (!file) {
      throw new BadRequestException('No file uploaded.');
    }
    this.validateFile(file);
    const content = this.decodeText(file.buffer);

    const created = await this.documentsRepository.create({
      organizationId,
      uploadedById,
      title: deriveTitle(file.originalname),
      fileName: file.originalname,
      mimeType: file.mimetype,
      fileSizeBytes: file.size,
      content,
      status: 'PENDING',
    });

    await this.documentIngestionService.ingest({
      id: created.id,
      organizationId,
      content,
    });

    await this.notifyDocumentUploaded(
      organizationId,
      uploadedById,
      created.id,
      created.fileName,
    );

    return DocumentResponseDto.fromEntity(
      await this.mustFind(created.id, organizationId),
    );
  }

  /** Sprint 14 — never allowed to throw back into the caller, same
   * "notification failures must never break a real feature" rule every
   * other `emitWorkflowEvent`-shaped method in this codebase follows. */
  private async notifyDocumentUploaded(
    organizationId: string,
    userId: string,
    documentId: string,
    fileName: string,
  ): Promise<void> {
    try {
      await this.eventEmitter.emitAsync('RAG_DOCUMENT_UPLOADED', {
        organizationId,
        userId,
        event: 'RAG_DOCUMENT_UPLOADED',
        entityType: 'document',
        entityId: documentId,
        context: { fileName },
      });
    } catch {
      // Swallowed deliberately — see this method's doc comment.
    }
  }

  async findAll(
    organizationId: string,
    query: QueryDocumentsDto,
  ): Promise<PaginatedDocumentsResponseDto> {
    const { items, total } = await this.documentsRepository.findManyPaginated(
      organizationId,
      { search: query.search, status: query.status },
      query.page,
      query.limit,
    );
    return PaginatedDocumentsResponseDto.build(
      items.map((d) => DocumentSummaryResponseDto.fromEntity(d)),
      total,
      query.page,
      query.limit,
    );
  }

  async findOne(
    id: string,
    organizationId: string,
  ): Promise<DocumentResponseDto> {
    return DocumentResponseDto.fromEntity(
      await this.mustFind(id, organizationId),
    );
  }

  async remove(id: string, organizationId: string): Promise<void> {
    await this.mustFind(id, organizationId);
    // Chunks are a derived artifact (regenerable by reindex from
    // `content`, if the Document weren't also being deleted) — hard
    // delete is fine, unlike the Document row itself.
    await this.documentChunksRepository.deleteAllForDocument(id);
    await this.documentsRepository.softDelete(id);
  }

  async reindex(
    id: string,
    organizationId: string,
  ): Promise<DocumentResponseDto> {
    const document = await this.mustFind(id, organizationId);
    await this.documentIngestionService.ingest({
      id: document.id,
      organizationId,
      content: document.content,
    });
    return DocumentResponseDto.fromEntity(
      await this.mustFind(id, organizationId),
    );
  }

  async getChunks(
    id: string,
    organizationId: string,
    query: QueryChunksDto,
  ): Promise<PaginatedDocumentChunksResponseDto> {
    await this.mustFind(id, organizationId);
    const { items, total } =
      await this.documentChunksRepository.findByDocumentPaginated(
        id,
        organizationId,
        query.page,
        query.limit,
      );
    return PaginatedDocumentChunksResponseDto.build(
      items.map((c) => DocumentChunkResponseDto.fromEntity(c)),
      total,
      query.page,
      query.limit,
    );
  }

  private async mustFind(
    id: string,
    organizationId: string,
  ): Promise<DocumentWithRelations> {
    const document = await this.documentsRepository.findById(
      id,
      organizationId,
    );
    if (!document) {
      throw new NotFoundException(`Document ${id} was not found.`);
    }
    return document;
  }

  private validateFile(file: Express.Multer.File): void {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException(
        `File exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB upload limit.`,
      );
    }
    const ext = extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      throw new BadRequestException(
        `Unsupported file type "${ext || '(none)'}". Allowed: ${ALLOWED_EXTENSIONS.join(', ')}.`,
      );
    }
  }

  private decodeText(buffer: Buffer): string {
    const text = buffer.toString('utf-8');
    const replacementCount = (text.match(/�/g) ?? []).length;
    if (
      text.length > 0 &&
      replacementCount / text.length > REPLACEMENT_CHAR_RATIO_LIMIT
    ) {
      throw new BadRequestException(
        'File does not appear to be valid UTF-8 text.',
      );
    }
    if (text.trim().length === 0) {
      throw new BadRequestException('File is empty.');
    }
    if (text.length > MAX_DOCUMENT_CHARS) {
      throw new BadRequestException(
        `Document text exceeds the ${MAX_DOCUMENT_CHARS.toLocaleString()}-character limit.`,
      );
    }
    return text;
  }
}

function deriveTitle(fileName: string): string {
  const withoutExtension = fileName.replace(/\.[^./]+$/, '');
  return withoutExtension.trim().length > 0 ? withoutExtension : fileName;
}
