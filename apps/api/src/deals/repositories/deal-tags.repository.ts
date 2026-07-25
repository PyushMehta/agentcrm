import { Injectable } from '@nestjs/common';
import { DealTag } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

/**
 * Deals have no dedicated tag-management endpoint (not part of this
 * sprint's API list) — tags are get-or-created inline by
 * DealsService.create/update, identical pattern to Sprint 2/3's
 * TagsRepository/CompanyTagsRepository. This is the only class that
 * touches the `deal_tags` table.
 */
@Injectable()
export class DealTagsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findOrCreateMany(
    organizationId: string,
    createdById: string,
    names: string[],
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DealTag[]> {
    if (names.length === 0) {
      return [];
    }

    const uniqueNames = [
      ...new Set(names.map((name) => name.trim()).filter(Boolean)),
    ];

    return Promise.all(
      uniqueNames.map((name) =>
        client.dealTag.upsert({
          where: { organizationId_name: { organizationId, name } },
          update: {},
          create: { organizationId, createdById, name },
        }),
      ),
    );
  }
}
