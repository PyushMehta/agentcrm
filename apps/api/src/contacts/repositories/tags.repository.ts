import { Injectable } from '@nestjs/common';
import { Tag } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

/**
 * Tags have no dedicated feature module or controller in Sprint 2 (not
 * part of this sprint's API surface) — they're managed as an
 * implementation detail of Contacts, get-or-created inline by
 * ContactsService.create/update. This repository is the only class that
 * touches the `tags` table.
 */
@Injectable()
export class TagsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates any tag names that don't already exist for this Organization
   * and returns the full set of matching Tag rows (existing + newly
   * created), scoped to organizationId — reusable, per docs' "reusable
   * tags" requirement, instead of creating a duplicate row per contact. */
  async findOrCreateMany(
    organizationId: string,
    createdById: string,
    names: string[],
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Tag[]> {
    if (names.length === 0) {
      return [];
    }

    const uniqueNames = [
      ...new Set(names.map((name) => name.trim()).filter(Boolean)),
    ];

    return Promise.all(
      uniqueNames.map((name) =>
        client.tag.upsert({
          where: { organizationId_name: { organizationId, name } },
          update: {},
          create: { organizationId, createdById, name },
        }),
      ),
    );
  }
}
