import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { StagesService } from './stages.service';
import { UpdateStageDto } from './dto/update-stage.dto';
import { StageResponseDto } from './dto/stage-response.dto';

/**
 * A deliberately separate controller from PipelinesController — `PATCH
 * /stages/:id` and `DELETE /stages/:id` sit under `/stages`, not
 * `/pipelines/:id/stages/:id`, per this sprint's API spec (a Stage is
 * addressed directly by its own ID, without needing its parent
 * Pipeline's ID in the URL). Same pattern as Sprint 4's TimelineController
 * being separate from ContactsController/CompaniesController for the
 * same "different route prefix" reason.
 */
@Controller('stages')
export class StagesController {
  constructor(private readonly stagesService: StagesService) {}

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStageDto,
  ): Promise<StageResponseDto> {
    return this.stagesService.update(id, user.organizationId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.stagesService.remove(id, user.organizationId);
  }
}
