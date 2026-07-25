import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PipelineStage } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';
import { StagesRepository } from './stages.repository';
import { CreateStageDto } from './dto/create-stage.dto';
import { UpdateStageDto } from './dto/update-stage.dto';
import { StageResponseDto } from './dto/stage-response.dto';

/**
 * Owns PipelineStage business rules: append-vs-insert ordering on
 * create, the reorder-on-update transaction, and the "can't delete a
 * Stage with active Deals" safety rail. Injects `PrismaService` directly
 * (not just `StagesRepository`) for exactly one reason — `$transaction`
 * orchestration for reordering — same pattern AuthService uses for
 * registration's multi-table write; every actual table access still
 * goes through StagesRepository.
 */
@Injectable()
export class StagesService {
  constructor(
    private readonly stagesRepository: StagesRepository,
    private readonly prisma: PrismaService,
  ) {}

  async create(
    organizationId: string,
    createdById: string,
    pipelineId: string,
    dto: CreateStageDto,
  ): Promise<StageResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const siblings = await this.stagesRepository.findAllForPipeline(
        pipelineId,
        organizationId,
        tx,
      );
      // Omitted order = append at the end; an explicit order clamps into
      // the valid [0, siblings.length] range rather than trusting the
      // client's number outright.
      const targetOrder =
        dto.order === undefined
          ? siblings.length
          : Math.max(0, Math.min(dto.order, siblings.length));

      const stage = await this.stagesRepository.create(
        {
          organizationId,
          createdById,
          pipelineId,
          name: dto.name,
          order: siblings.length, // always append first — see below
          isWon: dto.isWon,
          isLost: dto.isLost,
        },
        tx,
      );

      // Fold the new Stage into a full reorder alongside its siblings
      // whenever a non-append position was requested — reuses the exact
      // same renumbering primitive as update()'s reorder path instead of
      // a second, subtly different "insert at position N" code path.
      if (targetOrder < siblings.length) {
        const orderedIds = siblings.map((s) => s.id);
        orderedIds.splice(targetOrder, 0, stage.id);
        await this.stagesRepository.reorder(orderedIds, tx);
        return StageResponseDto.fromEntity({ ...stage, order: targetOrder });
      }

      return StageResponseDto.fromEntity(stage);
    });
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateStageDto,
  ): Promise<StageResponseDto> {
    const existing = await this.stagesRepository.findById(id, organizationId);
    if (!existing) {
      throw new NotFoundException(`Stage ${id} was not found.`);
    }

    if (dto.order !== undefined && dto.order !== existing.order) {
      await this.reorder(
        existing.id,
        existing.pipelineId,
        organizationId,
        dto.order,
      );
    }

    const updated = await this.stagesRepository.update(id, {
      name: dto.name,
      isWon: dto.isWon,
      isLost: dto.isLost,
    });

    return StageResponseDto.fromEntity(updated);
  }

  /** Used by DealsService (create and move) to resolve and validate a
   * client-supplied `stageId` in one call: it must exist, belong to the
   * caller's Organization, AND belong to the specific `pipelineId`
   * given — a Stage from a different Pipeline is rejected the same way
   * a nonexistent one is, since a Deal's Pipeline is immutable (see
   * prisma/schema.prisma's Deal comment). Returns the full entity
   * (rather than void, unlike other `assertBelongsToOrganization`
   * methods in this codebase) because callers need `isWon`/`isLost` to
   * derive the Deal's status. */
  async findValidatedStage(
    stageId: string,
    pipelineId: string,
    organizationId: string,
  ): Promise<PipelineStage> {
    const stage = await this.stagesRepository.findById(stageId, organizationId);
    if (!stage || stage.pipelineId !== pipelineId) {
      throw new NotFoundException(
        `Stage ${stageId} was not found in this pipeline.`,
      );
    }
    return stage;
  }

  async remove(id: string, organizationId: string): Promise<void> {
    const existing = await this.stagesRepository.findById(id, organizationId);
    if (!existing) {
      throw new NotFoundException(`Stage ${id} was not found.`);
    }

    const activeDeals = await this.stagesRepository.countActiveDeals(id);
    if (activeDeals > 0) {
      throw new ConflictException(
        `Cannot delete this stage — ${activeDeals} deal(s) are still in it. Move them to another stage first.`,
      );
    }

    await this.stagesRepository.softDelete(id);
  }

  /** Renumbers every Stage in a Pipeline so `stageId` lands at
   * `newOrder` (clamped to the valid range), in one transaction. */
  private async reorder(
    stageId: string,
    pipelineId: string,
    organizationId: string,
    newOrder: number,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx: PrismaTransactionClient) => {
      const siblings = await this.stagesRepository.findAllForPipeline(
        pipelineId,
        organizationId,
        tx,
      );
      const withoutMoved = siblings.filter((s) => s.id !== stageId);
      const clamped = Math.max(0, Math.min(newOrder, withoutMoved.length));
      const orderedIds = withoutMoved.map((s) => s.id);
      orderedIds.splice(clamped, 0, stageId);
      await this.stagesRepository.reorder(orderedIds, tx);
    });
  }
}
