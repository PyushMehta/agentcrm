import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AiLeadScoreResponse, ConvertLeadResult } from '@agentcrm/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { LeadsService } from './leads.service';
import { QueryLeadsDto } from './dto/query-leads.dto';
import { UpdateLeadScoreDto } from './dto/update-lead-score.dto';
import { ConvertLeadDto } from './dto/convert-lead.dto';
import { LeadResponseDto } from './dto/lead-response.dto';
import { PaginatedLeadsResponseDto } from './dto/paginated-leads-response.dto';

/**
 * No route accepts an organizationId from the client — every method
 * takes it from `@CurrentUser()`, same enforcement posture as
 * `ContactsController` (a "lead" IS a Contact — see LeadsService's
 * class comment). No route-level `@RequirePermissions()`: matches
 * every other domain controller in this codebase (Contacts, Companies,
 * Activities, Email) — `contact:read`/`contact:write` exist as seeded
 * Permission keys (checked by `ToolExecutorService` for the AI agent's
 * tool-calling path) but no REST controller in this app enforces a
 * permission decorator; any authenticated Organization member manages
 * its own Contacts/Leads. `GET /ai/leads/:id/score` alone gets
 * `ThrottlerGuard` — the one route here that triggers a real outbound
 * AI call, same reasoning as `AiSummaryController`/`AiSalesController`.
 */
@Controller()
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Get('leads')
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryLeadsDto,
  ): Promise<PaginatedLeadsResponseDto> {
    return this.leadsService.getLeads(user.organizationId, query);
  }

  @Get('leads/:id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LeadResponseDto> {
    return this.leadsService.getLead(id, user.organizationId);
  }

  @Patch('leads/:id/score')
  updateScore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeadScoreDto,
  ): Promise<LeadResponseDto> {
    return this.leadsService.updateLeadScore(
      id,
      user.organizationId,
      dto.score,
    );
  }

  @Post('leads/:id/convert')
  convert(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertLeadDto,
  ): Promise<ConvertLeadResult> {
    return this.leadsService.convertLead(
      id,
      user.organizationId,
      user.userId,
      dto,
    );
  }

  @Get('ai/leads/:id/score')
  @UseGuards(ThrottlerGuard)
  getAiScore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AiLeadScoreResponse> {
    return this.leadsService.getAiScore(id, user.organizationId);
  }
}
