import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AiSummaryResponse } from '@agentcrm/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { ContactSummaryService } from './contact-summary.service';
import { CompanySummaryService } from './company-summary.service';
import { DealSummaryService } from './deal-summary.service';
import { PipelineSummaryService } from './pipeline-summary.service';
import { ActivitySummaryService } from './activity-summary.service';

/**
 * Deliberately thin — every route is one line, delegating to a
 * *SummaryService for context assembly (which itself delegates
 * generation to AiService). `ThrottlerGuard` is applied at the
 * controller level (not globally — see AiSummaryModule's
 * `ThrottlerModule.forRoot`) since these are the only endpoints in the
 * app that trigger an outbound AI call, and are the only ones worth
 * protecting from being hammered.
 *
 * No route ever 500s for an AI-layer failure — every *SummaryService
 * returns a well-formed `AiSummaryResponse` (`status: 'ok' | 'unavailable'`)
 * because `AiService.generateSummary` already converted any AI failure
 * into that shape. A 404 here only ever means "no such Contact/Company/
 * Deal/Pipeline/Activity in your Organization," same as every other
 * `:id` route in this codebase.
 */
@UseGuards(ThrottlerGuard)
@Controller('ai/summaries')
export class AiSummaryController {
  constructor(
    private readonly contactSummaryService: ContactSummaryService,
    private readonly companySummaryService: CompanySummaryService,
    private readonly dealSummaryService: DealSummaryService,
    private readonly pipelineSummaryService: PipelineSummaryService,
    private readonly activitySummaryService: ActivitySummaryService,
  ) {}

  @Get('contact/:id')
  getContactSummary(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiSummaryResponse> {
    return this.contactSummaryService.summarize(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Get('company/:id')
  getCompanySummary(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiSummaryResponse> {
    return this.companySummaryService.summarize(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Get('deal/:id')
  getDealSummary(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiSummaryResponse> {
    return this.dealSummaryService.summarize(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Get('pipeline/:id')
  getPipelineSummary(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiSummaryResponse> {
    return this.pipelineSummaryService.summarize(
      id,
      user.organizationId,
      user.userId,
    );
  }

  @Get('activity/:id')
  getActivitySummary(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AiSummaryResponse> {
    return this.activitySummaryService.summarize(
      id,
      user.organizationId,
      user.userId,
    );
  }
}
