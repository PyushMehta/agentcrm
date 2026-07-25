import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type {
  AiEmailDraftResponse,
  AiRecommendationResponse,
} from '@agentcrm/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { SalesAssistantService } from './sales-assistant.service';

/**
 * Thin — every route is one line into `SalesAssistantService`, same
 * posture as `AiSummaryController` (Sprint 7). `ThrottlerGuard` is
 * applied at the controller level via this module's own
 * `ThrottlerModule.forRoot` (see `ai-sales.module.ts`) — a separate
 * limiter from `AiSummaryModule`'s, since these are a distinct set of
 * AI-generation endpoints with their own budget, not because the app
 * needs two different rate-limiting policies for its own sake.
 *
 * No route ever 500s for an AI-layer failure — `SalesAssistantService`'s
 * methods always resolve, because `AiService.generateRecommendation`/
 * `generateEmailDraft` already convert any AI failure into
 * `{status: 'unavailable', ...}` (see `docs/04_ARCHITECTURE.md` §10).
 */
@UseGuards(ThrottlerGuard)
@Controller('ai/sales')
export class AiSalesController {
  constructor(private readonly salesAssistantService: SalesAssistantService) {}

  @Get('deals/:id/next-action')
  getNextAction(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiRecommendationResponse> {
    return this.salesAssistantService.getNextAction(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Get('deals/:id/coaching')
  getCoaching(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiRecommendationResponse> {
    return this.salesAssistantService.getCoaching(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Get('deals/:id/follow-up')
  getFollowUp(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiRecommendationResponse> {
    return this.salesAssistantService.getFollowUpSuggestion(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Get('deals/:id/risk-analysis')
  getRiskAnalysis(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiRecommendationResponse> {
    return this.salesAssistantService.getRiskAnalysis(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Get('contacts/:id/email')
  getFollowUpEmail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiEmailDraftResponse> {
    return this.salesAssistantService.getFollowUpEmail(
      id,
      user.organizationId,
      user.userId,
    );
  }
}
