import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AiModule } from '../ai/ai.module';
import { DocumentsController } from './documents.controller';
import { RagController } from './rag.controller';
import { DocumentsService } from './documents.service';
import { DocumentIngestionService } from './document-ingestion.service';
import { ChunkingService } from './chunking.service';
import { EmbeddingService } from './embedding.service';
import { RetrievalService } from './retrieval.service';
import { RagAnswerService } from './rag-answer.service';
import { DocumentsRepository } from './repositories/documents.repository';
import { DocumentChunksRepository } from './repositories/document-chunks.repository';
import { DocumentQueryLogsRepository } from './repositories/document-query-logs.repository';

/**
 * Sprint 9 (RAG Knowledge Base). One-directional dependency on `AiModule`
 * only — Documents/chunks/query-logs are wholly owned by this module, so
 * unlike Deals↔Pipelines or Contacts↔Companies there's no cycle to
 * `forwardRef` around. Its own `ThrottlerModule.forRoot` (distinct name
 * from `ai-summary`'s and `ai-sales`'s) scopes rate limiting to
 * `DocumentsController`/`RagController` only.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot([{ name: 'rag', ttl: 60_000, limit: 20 }]),
    AiModule,
  ],
  controllers: [DocumentsController, RagController],
  providers: [
    DocumentsService,
    DocumentIngestionService,
    ChunkingService,
    EmbeddingService,
    RetrievalService,
    RagAnswerService,
    DocumentsRepository,
    DocumentChunksRepository,
    DocumentQueryLogsRepository,
  ],
})
export class RagModule {}
