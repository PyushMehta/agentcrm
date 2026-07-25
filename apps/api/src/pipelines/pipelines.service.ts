import {
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  PipelinesRepository,
  PipelineFilters,
  PipelineSort,
} from './pipelines.repository';
import { StagesRepository } from './stages.repository';
import { CreatePipelineDto } from './dto/create-pipeline.dto';
import { UpdatePipelineDto } from './dto/update-pipeline.dto';
import { QueryPipelinesDto } from './dto/query-pipelines.dto';
import { QueryBoardDto } from '../deals/dto/query-board.dto';
import { PipelineResponseDto } from './dto/pipeline-response.dto';
import { PaginatedPipelinesResponseDto } from './dto/paginated-pipelines-response.dto';
import { PipelineBoardResponseDto } from './dto/pipeline-board-response.dto';
import { BoardStageDto } from './dto/board-stage.dto';
import { DealsService } from '../deals/deals.service';

/** A brand-new Pipeline is seeded with these Stages, in order, so
 * "Create Pipeline" is immediately useful rather than an empty board —
 * lifted directly from the sprint brief's own example stage list. The
 * last two are the Won/Lost terminal columns every Pipeline needs (see
 * PipelineStage.isWon/isLost in prisma/schema.prisma). */
const DEFAULT_STAGES: { name: string; isWon?: boolean; isLost?: boolean }[] = [
  { name: 'Lead' },
  { name: 'Qualified' },
  { name: 'Demo Scheduled' },
  { name: 'Proposal Sent' },
  { name: 'Negotiation' },
  { name: 'Won', isWon: true },
  { name: 'Lost', isLost: true },
];

/**
 * Owns Pipeline business rules: duplicate-name checking, default-stage
 * seeding on create, archive/unarchive, and Kanban board assembly. See
 * DealsService's class comment for why `forwardRef(() => DealsService)`
 * is necessary here (a genuine bidirectional dependency, not an
 * oversight).
 */
@Injectable()
export class PipelinesService {
  constructor(
    private readonly pipelinesRepository: PipelinesRepository,
    private readonly stagesRepository: StagesRepository,
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => DealsService))
    private readonly dealsService: DealsService,
  ) {}

  async create(
    organizationId: string,
    createdById: string,
    dto: CreatePipelineDto,
  ): Promise<PipelineResponseDto> {
    await this.assertNameAvailable(organizationId, dto.name);

    const pipelineId = await this.prisma.$transaction(async (tx) => {
      const pipeline = await this.pipelinesRepository.create(
        {
          organizationId,
          createdById,
          name: dto.name,
          description: dto.description,
        },
        tx,
      );
      await Promise.all(
        DEFAULT_STAGES.map((stage, index) =>
          this.stagesRepository.create(
            {
              organizationId,
              createdById,
              pipelineId: pipeline.id,
              name: stage.name,
              order: index,
              isWon: stage.isWon,
              isLost: stage.isLost,
            },
            tx,
          ),
        ),
      );
      return pipeline.id;
    });

    return this.findOne(pipelineId, organizationId);
  }

  async findOne(
    id: string,
    organizationId: string,
  ): Promise<PipelineResponseDto> {
    const pipeline = await this.pipelinesRepository.findById(
      id,
      organizationId,
    );
    if (!pipeline) {
      throw new NotFoundException(`Pipeline ${id} was not found.`);
    }
    return PipelineResponseDto.fromEntity(pipeline);
  }

  async findAll(
    organizationId: string,
    query: QueryPipelinesDto,
  ): Promise<PaginatedPipelinesResponseDto> {
    const filters: PipelineFilters = {
      search: query.search,
      includeArchived: query.includeArchived,
    };
    const sort: PipelineSort = { field: query.sortBy, order: query.sortOrder };

    const { items, total } = await this.pipelinesRepository.findManyPaginated(
      organizationId,
      filters,
      sort,
      query.page,
      query.limit,
    );

    return PaginatedPipelinesResponseDto.build(
      items.map((item) => PipelineResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdatePipelineDto,
  ): Promise<PipelineResponseDto> {
    const existing = await this.pipelinesRepository.findById(
      id,
      organizationId,
    );
    if (!existing) {
      throw new NotFoundException(`Pipeline ${id} was not found.`);
    }

    if (dto.name && dto.name !== existing.name) {
      await this.assertNameAvailable(organizationId, dto.name, id);
    }

    const archivedAt =
      dto.archived === undefined ? undefined : dto.archived ? new Date() : null;

    const updated = await this.pipelinesRepository.update(id, {
      name: dto.name,
      description: dto.description,
      archivedAt,
    });

    return PipelineResponseDto.fromEntity(updated);
  }

  async remove(id: string, organizationId: string): Promise<void> {
    const existing = await this.pipelinesRepository.findById(
      id,
      organizationId,
    );
    if (!existing) {
      throw new NotFoundException(`Pipeline ${id} was not found.`);
    }
    // Soft-delete only — not blocked by existing Deals, matching the
    // established Company/Contact precedent (Sprint 3): dependents keep
    // pointing at the now-deleted parent rather than being cascaded or
    // the delete being refused. Individual Deals remain directly
    // reachable via GET /deals/:id; they simply no longer appear on any
    // active Kanban board once their Pipeline is gone. Contrast with
    // StagesService.remove, which DOES block deletion — see that
    // method's comment for why the two cases differ.
    await this.pipelinesRepository.softDelete(id);
  }

  /** Used by DealsService to verify a client-supplied `pipelineId`
   * actually belongs to the caller's Organization before a Deal is ever
   * linked to it — same posture as ContactsService/CompaniesService's
   * identically-named methods. */
  async assertBelongsToOrganization(
    pipelineId: string,
    organizationId: string,
  ): Promise<void> {
    const pipeline = await this.pipelinesRepository.findById(
      pipelineId,
      organizationId,
    );
    if (!pipeline) {
      throw new NotFoundException(
        `Pipeline ${pipelineId} was not found in this organization.`,
      );
    }
  }

  /** Assembles the Kanban board: every Stage in the Pipeline (in order),
   * each carrying its own Deals plus a `dealCount`/`totalValue`
   * aggregate — the sprint's explicit "Show deal counts, Show total
   * value per stage" requirements. Deals are fetched once for the whole
   * Pipeline (via DealsService.getBoardData) and grouped by `stageId` in
   * memory rather than one query per Stage — see
   * DealsRepository.findAllForBoard. */
  async getBoard(
    id: string,
    organizationId: string,
    query: QueryBoardDto,
  ): Promise<PipelineBoardResponseDto> {
    const pipeline = await this.pipelinesRepository.findById(
      id,
      organizationId,
    );
    if (!pipeline) {
      throw new NotFoundException(`Pipeline ${id} was not found.`);
    }

    const cards = await this.dealsService.getBoardData(
      organizationId,
      id,
      query,
    );

    const board = new PipelineBoardResponseDto();
    board.pipeline = {
      id: pipeline.id,
      name: pipeline.name,
      description: pipeline.description,
    };
    board.stages = pipeline.stages
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((stage) => {
        const stageDeals = cards.filter((card) => card.stageId === stage.id);
        const totalValue = stageDeals.reduce(
          (sum, card) => sum + (card.value ? BigInt(card.value) : 0n),
          0n,
        );
        const boardStage = new BoardStageDto();
        boardStage.id = stage.id;
        boardStage.name = stage.name;
        boardStage.order = stage.order;
        boardStage.isWon = stage.isWon;
        boardStage.isLost = stage.isLost;
        boardStage.dealCount = stageDeals.length;
        boardStage.totalValue = totalValue.toString();
        boardStage.deals = stageDeals;
        return boardStage;
      });

    return board;
  }

  private async assertNameAvailable(
    organizationId: string,
    name: string,
    excludePipelineId?: string,
  ): Promise<void> {
    const existing = await this.pipelinesRepository.findByName(
      organizationId,
      name,
      excludePipelineId,
    );
    if (existing) {
      throw new ConflictException(
        `A pipeline named "${name}" already exists in this organization.`,
      );
    }
  }
}
