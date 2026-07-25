import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ThrottlerGuard } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { DocumentsService } from './documents.service';
import { QueryDocumentsDto } from './dto/query-documents.dto';
import { QueryChunksDto } from './dto/query-chunks.dto';
import { DocumentResponseDto } from './dto/document-response.dto';
import { PaginatedDocumentsResponseDto } from './dto/paginated-documents-response.dto';
import { PaginatedDocumentChunksResponseDto } from './dto/document-chunk-response.dto';

/**
 * Thin — file validation and text decoding live in `DocumentsService`,
 * not here. `memoryStorage()` (not `diskStorage()`) is deliberate —
 * "safe file handling for uploads" means nothing written to disk at
 * all, since there's no cleanup job (no background jobs — see this
 * sprint's exclusions) that would ever remove a stray temp file.
 *
 * Rate-limited: uploading and reindexing both trigger a real embedding
 * call, same "protect the local model from being hammered" reasoning as
 * `AiSummaryController`/`AiSalesController`.
 */
@UseGuards(ThrottlerGuard)
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DocumentResponseDto> {
    return this.documentsService.upload(user.organizationId, user.userId, file);
  }

  @Get()
  findAll(
    @Query() query: QueryDocumentsDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PaginatedDocumentsResponseDto> {
    return this.documentsService.findAll(user.organizationId, query);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DocumentResponseDto> {
    return this.documentsService.findOne(id, user.organizationId);
  }

  @Get(':id/chunks')
  getChunks(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryChunksDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PaginatedDocumentChunksResponseDto> {
    return this.documentsService.getChunks(id, user.organizationId, query);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    return this.documentsService.remove(id, user.organizationId);
  }

  @Post(':id/reindex')
  reindex(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DocumentResponseDto> {
    return this.documentsService.reindex(id, user.organizationId);
  }
}
