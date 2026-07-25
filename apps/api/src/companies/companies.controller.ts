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
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { QueryCompaniesDto } from './dto/query-companies.dto';
import { QueryCompanyContactsDto } from './dto/query-company-contacts.dto';
import { CompanyResponseDto } from './dto/company-response.dto';
import { PaginatedCompaniesResponseDto } from './dto/paginated-companies-response.dto';
import { PaginatedContactsResponseDto } from '../contacts/dto/paginated-contacts-response.dto';

/**
 * Same enforcement posture as Sprint 2's ContactsController: no route
 * accepts an organizationId from the client — every method takes it from
 * `@CurrentUser()`, resolved from the verified, live-checked access token
 * (see docs/AUTHENTICATION.md §8). The global JwtAuthGuard from AuthModule
 * protects every route here; no route-level @Roles()/@RequirePermissions()
 * is applied, matching this sprint's scope (no fine-grained Company
 * permission was requested).
 */
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCompanyDto,
  ): Promise<CompanyResponseDto> {
    return this.companiesService.create(user.organizationId, user.userId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryCompaniesDto,
  ): Promise<PaginatedCompaniesResponseDto> {
    return this.companiesService.findAll(user.organizationId, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CompanyResponseDto> {
    return this.companiesService.findOne(id, user.organizationId);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompanyDto,
  ): Promise<CompanyResponseDto> {
    return this.companiesService.update(
      id,
      user.organizationId,
      user.userId,
      dto,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.companiesService.remove(id, user.organizationId);
  }

  @Get(':id/contacts')
  getContacts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryCompanyContactsDto,
  ): Promise<PaginatedContactsResponseDto> {
    return this.companiesService.getContacts(
      id,
      user.organizationId,
      query.page,
      query.limit,
    );
  }
}
