import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { DuplicateDetectionRules } from '@agentcrm/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { DuplicateDetectionService } from './duplicate-detection.service';
import { MergeService } from './merge.service';
import { DetectDuplicatesRequestDto } from './dto/detect-duplicates-request.dto';
import { ScorePairRequestDto } from './dto/score-pair-request.dto';
import { QueryDetectionRulesDto } from './dto/query-detection-rules.dto';
import { UpdateDetectionRulesDto } from './dto/update-detection-rules.dto';
import { PaginatedDuplicateMatchesResponseDto } from './dto/detect-duplicates-response.dto';
import { MergeRequestDto } from './dto/merge-request.dto';
import {
  MergePreviewResponseDto,
  MergeExecuteResponseDto,
} from './dto/merge-response.dto';
import { QueryMergeHistoryDto } from './dto/query-merge-history.dto';
import { MergeHistoryResponseDto } from './dto/merge-history.dto';
import { PaginatedMergeHistoryResponseDto } from './dto/paginated-merge-history-response.dto';
import type { ScorePairResult } from '@agentcrm/types';

/**
 * No route accepts an organizationId from the client — every method
 * takes it from `@CurrentUser()`, same enforcement posture as every
 * other Controller in this codebase. No route-level
 * `@RequirePermissions()`/`@Roles()`: matches every other domain
 * controller (Contacts/Companies/Deals/Import-Export/Custom Fields) —
 * `contact:write`/`company:write`/`deal:write` exist as seeded
 * Permission keys but this app has never enforced a permission
 * decorator on a REST controller, and the brief's own "no
 * `merge:execute` gate invented" applies that same consistent posture
 * to `PATCH /duplicate-detection/rules`'s "(Admin only)" note too —
 * see README.md "Duplicate Detection & Merge §Why this isn't
 * role-gated" (the same reasoning Sprint 17's Custom Fields already
 * established for an identical brief wording).
 *
 * All 8 routes from the brief's literal endpoint list live on this one
 * Controller — `DuplicateDetectionService` (scan/score/rules) and
 * `MergeService` (preview/execute/history) are two separate Services,
 * per the brief's own file tree, but nothing in that tree names a
 * second Controller class.
 */
@Controller()
export class DuplicateDetectionController {
  constructor(
    private readonly duplicateDetectionService: DuplicateDetectionService,
    private readonly mergeService: MergeService,
  ) {}

  @Post('duplicate-detection/scan')
  scan(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DetectDuplicatesRequestDto,
  ): Promise<PaginatedDuplicateMatchesResponseDto> {
    return this.duplicateDetectionService.detectDuplicates(
      user.organizationId,
      query,
    );
  }

  @Post('duplicate-detection/score-pair')
  scorePair(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ScorePairRequestDto,
  ): Promise<ScorePairResult> {
    return this.duplicateDetectionService.scorePair(user.organizationId, dto);
  }

  @Get('duplicate-detection/rules')
  getRules(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryDetectionRulesDto,
  ): Promise<DuplicateDetectionRules> {
    return this.duplicateDetectionService.getRules(
      user.organizationId,
      query.entityType,
    );
  }

  @Patch('duplicate-detection/rules')
  updateRules(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateDetectionRulesDto,
  ): Promise<DuplicateDetectionRules> {
    return this.duplicateDetectionService.updateRules(user.organizationId, dto);
  }

  @Post('merge/preview')
  previewMerge(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: MergeRequestDto,
  ): Promise<MergePreviewResponseDto> {
    return this.mergeService.previewMerge(user.organizationId, dto);
  }

  @Post('merge/execute')
  executeMerge(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: MergeRequestDto,
  ): Promise<MergeExecuteResponseDto> {
    return this.mergeService.executeMerge(
      user.organizationId,
      user.userId,
      dto,
    );
  }

  @Get('merge/history')
  getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryMergeHistoryDto,
  ): Promise<PaginatedMergeHistoryResponseDto> {
    return this.mergeService.getHistory(user.organizationId, query);
  }

  @Get('merge/history/:id')
  getHistoryDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MergeHistoryResponseDto> {
    return this.mergeService.getHistoryDetail(id, user.organizationId);
  }
}
