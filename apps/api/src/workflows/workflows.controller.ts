import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { WorkflowExecutionResult } from '@agentcrm/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { WorkflowsService } from './workflows.service';
import { CreateWorkflowDto } from './dto/create-workflow.dto';
import { UpdateWorkflowDto } from './dto/update-workflow.dto';
import { QueryWorkflowsDto } from './dto/query-workflows.dto';
import { TestWorkflowDto } from './dto/test-workflow.dto';
import { WorkflowResponseDto } from './dto/workflow-response.dto';
import { PaginatedWorkflowsResponseDto } from './dto/paginated-workflows-response.dto';

/**
 * Same enforcement posture as every prior sprint's Controller: no route
 * accepts an organizationId from the client — every method takes it from
 * `@CurrentUser()`, resolved from the verified, live-checked access
 * token. `POST /workflows/:id/test` runs the Workflow's actions for
 * real (it is not a dry-run/simulation) against the caller-supplied
 * sample data — see `WorkflowsService.test`'s doc comment for why it
 * deliberately bypasses the `enabled` check.
 *
 * `ThrottlerGuard` (via this module's own `ThrottlerModule.forRoot` —
 * see `workflows.module.ts`) guards the whole controller, same posture
 * as `DocumentsController`: only `test` actually triggers an AI call,
 * but applying the guard controller-wide (rather than per-route) is the
 * established convention here, not a gap.
 */
@UseGuards(ThrottlerGuard)
@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly workflowsService: WorkflowsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateWorkflowDto,
  ): Promise<WorkflowResponseDto> {
    return this.workflowsService.create(user.organizationId, user.userId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryWorkflowsDto,
  ): Promise<PaginatedWorkflowsResponseDto> {
    return this.workflowsService.findAll(user.organizationId, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WorkflowResponseDto> {
    return this.workflowsService.findOne(id, user.organizationId);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkflowDto,
  ): Promise<WorkflowResponseDto> {
    return this.workflowsService.update(id, user.organizationId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.workflowsService.remove(id, user.organizationId);
  }

  @Patch(':id/enable')
  enable(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WorkflowResponseDto> {
    return this.workflowsService.setEnabled(id, user.organizationId, true);
  }

  @Patch(':id/disable')
  disable(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WorkflowResponseDto> {
    return this.workflowsService.setEnabled(id, user.organizationId, false);
  }

  @Post(':id/test')
  test(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TestWorkflowDto,
  ): Promise<WorkflowExecutionResult> {
    return this.workflowsService.test(
      id,
      user.organizationId,
      user.userId,
      dto,
    );
  }
}
