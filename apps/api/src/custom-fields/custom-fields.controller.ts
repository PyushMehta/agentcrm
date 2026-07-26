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
import { CustomFieldsService } from './custom-fields.service';
import { CreateCustomFieldDto } from './dto/create-custom-field.dto';
import { UpdateCustomFieldDto } from './dto/update-custom-field.dto';
import { QueryCustomFieldsDto } from './dto/query-custom-fields.dto';
import { CustomFieldResponseDto } from './dto/custom-field-response.dto';
import { PaginatedCustomFieldsResponseDto } from './dto/paginated-custom-fields-response.dto';
import { CustomFieldsCatalogResponseDto } from './dto/custom-fields-catalog-response.dto';

/**
 * No route-level `@Roles()`/`@RequirePermissions()` — same posture as
 * every other domain Controller in this codebase (see ContactsController/
 * CompaniesController's class comments, and Import/Export's identical
 * note). The `/admin/` route prefix here (and `/admin/settings/...` on
 * the frontend) is the sprint brief's own naming for "this is where an
 * Admin manages the data model," not an enforced backend role gate —
 * every seeded Role (including MEMBER) already carries
 * `contact:write`/`company:write`/`deal:write` in this app (see
 * prisma/seed.ts), and the brief's own instruction #8 is "no
 * `custom-field:manage` permission invented; Admins use those existing
 * permissions" — which, applied consistently with how those permissions
 * are (not) enforced anywhere else in this codebase today, means any
 * Organization member can manage custom fields, exactly like every
 * other CRM resource here. See README.md "Custom Fields §Why this
 * isn't role-gated."
 */
@Controller('admin')
export class CustomFieldsController {
  constructor(private readonly customFieldsService: CustomFieldsService) {}

  @Post('custom-fields')
  @HttpCode(HttpStatus.CREATED)
  createCustomField(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCustomFieldDto,
  ): Promise<CustomFieldResponseDto> {
    return this.customFieldsService.createCustomField(user.organizationId, dto);
  }

  @Get('custom-fields')
  getCustomFields(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryCustomFieldsDto,
  ): Promise<PaginatedCustomFieldsResponseDto> {
    return this.customFieldsService.getCustomFields(user.organizationId, query);
  }

  // Static reference data, its own literal path (`custom-fields-catalog`,
  // not `custom-fields/catalog`) so it can never collide with the
  // `custom-fields/:id` param route below.
  @Get('custom-fields-catalog')
  getCatalog(): CustomFieldsCatalogResponseDto {
    return CustomFieldsCatalogResponseDto.build();
  }

  @Get('custom-fields/:id')
  getCustomField(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CustomFieldResponseDto> {
    return this.customFieldsService.getCustomField(id, user.organizationId);
  }

  @Patch('custom-fields/:id')
  updateCustomField(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomFieldDto,
  ): Promise<CustomFieldResponseDto> {
    return this.customFieldsService.updateCustomField(
      id,
      user.organizationId,
      dto,
    );
  }

  @Delete('custom-fields/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteCustomField(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.customFieldsService.deleteCustomField(id, user.organizationId);
  }
}
