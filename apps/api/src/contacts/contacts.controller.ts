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
import { ContactsService } from './contacts.service';
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { QueryContactsDto } from './dto/query-contacts.dto';
import { ContactResponseDto } from './dto/contact-response.dto';
import { PaginatedContactsResponseDto } from './dto/paginated-contacts-response.dto';

/**
 * No route here accepts an organizationId from the client — every method
 * takes it from `@CurrentUser()`, which JwtStrategy populated from the
 * verified, live-checked access token (see docs/AUTHENTICATION.md §8).
 * This is the enforcement point for "never trust organization IDs sent
 * by the client": there is no parameter, query string, or body field a
 * caller could use to target another Organization's contacts, because
 * none of these methods read organization identity from anywhere else.
 *
 * A route-level `@Roles()`/`@RequirePermissions()` isn't applied here —
 * any authenticated member of the Organization may manage its Contacts in
 * Sprint 2 (matching this sprint's scope: no fine-grained Contact
 * permission was requested). The global JwtAuthGuard from AuthModule
 * still applies, so an unauthenticated caller is rejected before reaching
 * any of this.
 */
@Controller('contacts')
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateContactDto,
  ): Promise<ContactResponseDto> {
    return this.contactsService.create(user.organizationId, user.userId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryContactsDto,
  ): Promise<PaginatedContactsResponseDto> {
    return this.contactsService.findAll(user.organizationId, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ContactResponseDto> {
    return this.contactsService.findOne(id, user.organizationId);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContactDto,
  ): Promise<ContactResponseDto> {
    return this.contactsService.update(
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
    return this.contactsService.remove(id, user.organizationId);
  }
}
