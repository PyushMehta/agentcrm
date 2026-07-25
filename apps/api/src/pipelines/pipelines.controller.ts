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
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { PipelinesService } from './pipelines.service';
import { StagesService } from './stages.service';
import { CreatePipelineDto } from './dto/create-pipeline.dto';
import { UpdatePipelineDto } from './dto/update-pipeline.dto';
import { QueryPipelinesDto } from './dto/query-pipelines.dto';
import { CreateStageDto } from './dto/create-stage.dto';
import { PipelineResponseDto } from './dto/pipeline-response.dto';
import { PaginatedPipelinesResponseDto } from './dto/paginated-pipelines-response.dto';
import { StageResponseDto } from './dto/stage-response.dto';
import { PipelineBoardResponseDto } from './dto/pipeline-board-response.dto';
import { QueryBoardDto } from '../deals/dto/query-board.dto';

/**
 * Same enforcement posture as every prior sprint's Controller: no route
 * accepts an organizationId from the client — every method takes it from
 * `@CurrentUser()`, resolved from the verified, live-checked access
 * token. `PATCH /stages/:id` and `DELETE /stages/:id` are NOT here — see
 * StagesController, a separate controller because those two routes sit
 * under a different top-level path prefix (`/stages`, not `/pipelines`).
 */
@Controller('pipelines')
export class PipelinesController {
  constructor(
    private readonly pipelinesService: PipelinesService,
    private readonly stagesService: StagesService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePipelineDto,
  ): Promise<PipelineResponseDto> {
    return this.pipelinesService.create(user.organizationId, user.userId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryPipelinesDto,
  ): Promise<PaginatedPipelinesResponseDto> {
    return this.pipelinesService.findAll(user.organizationId, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PipelineResponseDto> {
    return this.pipelinesService.findOne(id, user.organizationId);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePipelineDto,
  ): Promise<PipelineResponseDto> {
    return this.pipelinesService.update(id, user.organizationId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.pipelinesService.remove(id, user.organizationId);
  }

  @Post(':id/stages')
  @HttpCode(HttpStatus.CREATED)
  createStage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) pipelineId: string,
    @Body() dto: CreateStageDto,
  ): Promise<StageResponseDto> {
    return this.stagesService.create(
      user.organizationId,
      user.userId,
      pipelineId,
      dto,
    );
  }

  @Get(':id/board')
  getBoard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryBoardDto,
  ): Promise<PipelineBoardResponseDto> {
    return this.pipelinesService.getBoard(id, user.organizationId, query);
  }
}
