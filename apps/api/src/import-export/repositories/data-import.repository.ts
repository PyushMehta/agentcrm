import { Injectable } from '@nestjs/common';
import { DataImportEntityType, DataImportStatus, Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

const DATA_IMPORT_INCLUDE = {
  user: true,
} satisfies Prisma.DataImportInclude;

export type DataImportWithRelations = Prisma.DataImportGetPayload<{
  include: typeof DATA_IMPORT_INCLUDE;
}>;

export interface CreateDataImportData {
  organizationId: string;
  userId: string;
  entityType: DataImportEntityType;
  recordCount: number;
  status: DataImportStatus;
  fieldMapping: Prisma.InputJsonValue;
  mappingName?: string;
  errorsSummary?: string;
  errorsDetail?: Prisma.InputJsonValue;
}

export interface DataImportFilters {
  status?: DataImportStatus;
  entityType?: DataImportEntityType;
}

/**
 * The only class permitted to query the `data_imports` table — same
 * "one Repository per table" discipline as every other Repository in
 * this codebase. `create` deliberately has no default `client` param
 * override needed beyond the standard one: an audit row is written
 * OUTSIDE the import's own transaction (see `ImportExecutorService`) —
 * a FAILED audit record must survive even though the transaction that
 * failed rolled back everything else.
 */
@Injectable()
export class DataImportRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: CreateDataImportData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DataImportWithRelations> {
    return client.dataImport.create({
      data,
      include: DATA_IMPORT_INCLUDE,
    });
  }

  async findManyPaginated(
    organizationId: string,
    filters: DataImportFilters,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: DataImportWithRelations[]; total: number }> {
    const where: Prisma.DataImportWhereInput = {
      organizationId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.entityType ? { entityType: filters.entityType } : {}),
    };

    const [items, total] = await Promise.all([
      client.dataImport.findMany({
        where,
        include: DATA_IMPORT_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.dataImport.count({ where }),
    ]);

    return { items, total };
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DataImportWithRelations | null> {
    return client.dataImport.findFirst({
      where: { id, organizationId },
      include: DATA_IMPORT_INCLUDE,
    });
  }
}
