import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AiRagAnswerResponse, AiRagSource } from '@agentcrm/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { RagAnswerService } from './rag-answer.service';
import { RagQueryDto } from './dto/rag-query.dto';

/**
 * Thin — `RagAnswerService` owns the whole retrieval → generation →
 * source-attachment flow (see that file). Rate-limited: every query
 * triggers a query embedding *and* (unless retrieval comes back empty)
 * a full local-model generation, the two most expensive operations in
 * this codebase per request.
 */
@UseGuards(ThrottlerGuard)
@Controller('rag')
export class RagController {
  constructor(private readonly ragAnswerService: RagAnswerService) {}

  @Post('query')
  query(
    @Body() body: RagQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiRagAnswerResponse> {
    return this.ragAnswerService.answer(
      body.query,
      user.organizationId,
      user.userId,
      body.documentIds,
    );
  }

  @Get('sources/:queryId')
  getSources(
    @Param('queryId', ParseUUIDPipe) queryId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiRagSource[]> {
    return this.ragAnswerService.getSources(queryId, user.organizationId);
  }
}
