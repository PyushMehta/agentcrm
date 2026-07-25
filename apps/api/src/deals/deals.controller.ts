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
import { DealsService } from './deals.service';
import { CreateDealDto } from './dto/create-deal.dto';
import { UpdateDealDto } from './dto/update-deal.dto';
import { MoveDealDto } from './dto/move-deal.dto';
import { QueryDealsDto } from './dto/query-deals.dto';
import { DealResponseDto } from './dto/deal-response.dto';
import { PaginatedDealsResponseDto } from './dto/paginated-deals-response.dto';

/**
 * Same enforcement posture as every prior sprint's Controller: no route
 * accepts an organizationId from the client — every method takes it from
 * `@CurrentUser()`, resolved from the verified, live-checked access
 * token. `PATCH /deals/:id/move` is intentionally the ONLY route that
 * can change `stageId` — see DealsService's class comment.
 */
@Controller('deals')
export class DealsController {
  constructor(private readonly dealsService: DealsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateDealDto,
  ): Promise<DealResponseDto> {
    return this.dealsService.create(user.organizationId, user.userId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryDealsDto,
  ): Promise<PaginatedDealsResponseDto> {
    return this.dealsService.findAll(user.organizationId, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DealResponseDto> {
    return this.dealsService.findOne(id, user.organizationId);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDealDto,
  ): Promise<DealResponseDto> {
    return this.dealsService.update(id, user.organizationId, user.userId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.dealsService.remove(id, user.organizationId);
  }

  @Patch(':id/move')
  move(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveDealDto,
  ): Promise<DealResponseDto> {
    return this.dealsService.move(id, user.organizationId, user.userId, dto);
  }
}
