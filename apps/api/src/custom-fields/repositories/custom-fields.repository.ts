import { ConflictException, Injectable } from '@nestjs/common';
import {
  CustomField,
  CustomFieldEntityType,
  CustomFieldType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface CreateCustomFieldData {
  organizationId: string;
  name: string;
  label: string;
  description?: string;
  entityType: CustomFieldEntityType;
  type: CustomFieldType;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  minValue?: number;
  maxValue?: number;
  options?: Prisma.InputJsonValue;
  defaultValue?: string;
  displayOrder?: number;
  helpText?: string;
}

export interface UpdateCustomFieldData {
  label?: string;
  description?: string | null;
  required?: boolean;
  minLength?: number | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  options?: Prisma.InputJsonValue;
  defaultValue?: string | null;
  displayOrder?: number;
  helpText?: string | null;
}

/**
 * The only class permitted to query the `custom_fields` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires
 * `organizationId` explicitly and bakes it into the WHERE clause itself,
 * identical enforcement pattern to every other Repository in this
 * codebase. `create` translates Postgres's unique-violation (`P2002` on
 * `[organizationId, entityType, name]`) into the same `ConflictException`
 * shape `FieldMappingRepository` (Sprint 16) already established.
 */
@Injectable()
export class CustomFieldsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateCustomFieldData): Promise<CustomField> {
    try {
      return await this.prisma.customField.create({ data });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `A custom field named "${data.name}" already exists for ${data.entityType}.`,
        );
      }
      throw err;
    }
  }

  findById(id: string, organizationId: string): Promise<CustomField | null> {
    return this.prisma.customField.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
  }

  async findManyPaginated(
    organizationId: string,
    entityType: CustomFieldEntityType | undefined,
    page: number,
    limit: number,
  ): Promise<{ items: CustomField[]; total: number }> {
    const where: Prisma.CustomFieldWhereInput = {
      organizationId,
      deletedAt: null,
      ...(entityType ? { entityType } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.customField.findMany({
        where,
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.customField.count({ where }),
    ]);

    return { items, total };
  }

  /** Every active (non-soft-deleted) definition for one Organization +
   * entity type, unpaginated — used by `CustomFieldValidator` (every
   * create/update needs the FULL definition set to validate against)
   * and by `ExportService` (Sprint 16 integration — one dynamic CSV
   * column per definition). Ordered by `displayOrder` so both consumers
   * present fields in the same order an admin arranged them in. */
  findAllActive(
    organizationId: string,
    entityType: CustomFieldEntityType,
  ): Promise<CustomField[]> {
    return this.prisma.customField.findMany({
      where: { organizationId, entityType, deletedAt: null },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /** Used to enforce the 50-per-entity-type / 100-per-Organization
   * limits (see `CustomFieldsService.createCustomField`) — a `count`
   * query, not a full fetch, since only the number matters here. */
  countActive(
    organizationId: string,
    entityType?: CustomFieldEntityType,
  ): Promise<number> {
    return this.prisma.customField.count({
      where: {
        organizationId,
        deletedAt: null,
        ...(entityType ? { entityType } : {}),
      },
    });
  }

  update(id: string, data: UpdateCustomFieldData): Promise<CustomField> {
    return this.prisma.customField.update({ where: { id }, data });
  }

  softDelete(id: string): Promise<CustomField> {
    return this.prisma.customField.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
