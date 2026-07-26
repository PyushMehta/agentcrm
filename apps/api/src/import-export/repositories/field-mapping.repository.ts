import { ConflictException, Injectable } from '@nestjs/common';
import { DataImportEntityType, FieldMapping, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface CreateFieldMappingData {
  organizationId: string;
  name: string;
  entityType: DataImportEntityType;
  mapping: Prisma.InputJsonValue;
}

/**
 * The only class permitted to query the `field_mappings` table.
 * `@@unique([organizationId, name, entityType])` on the model is the
 * real enforcement; `create` translates Postgres's unique-violation
 * (`P2002`) into the same `ConflictException` shape every other
 * duplicate-name check in this codebase throws, rather than leaking a
 * raw Prisma error to the controller.
 */
@Injectable()
export class FieldMappingRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateFieldMappingData): Promise<FieldMapping> {
    try {
      return await this.prisma.fieldMapping.create({ data });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `A field mapping named "${data.name}" already exists for ${data.entityType}.`,
        );
      }
      throw err;
    }
  }

  findMany(
    organizationId: string,
    entityType?: DataImportEntityType,
  ): Promise<FieldMapping[]> {
    return this.prisma.fieldMapping.findMany({
      where: {
        organizationId,
        ...(entityType ? { entityType } : {}),
      },
      orderBy: { name: 'asc' },
    });
  }

  findById(id: string, organizationId: string): Promise<FieldMapping | null> {
    return this.prisma.fieldMapping.findFirst({
      where: { id, organizationId },
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.fieldMapping.delete({ where: { id } });
  }
}
