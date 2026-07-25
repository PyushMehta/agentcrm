import { Injectable } from '@nestjs/common';
import { CompanyTag } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

/**
 * Companies have no dedicated tag-management endpoint in Sprint 3 (not
 * part of this sprint's API list) — tags are get-or-created inline by
 * CompaniesService.create/update, identical pattern to Sprint 2's
 * TagsRepository for Contacts. This is the only class that touches the
 * `company_tags` table.
 */
@Injectable()
export class CompanyTagsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findOrCreateMany(
    organizationId: string,
    createdById: string,
    names: string[],
    client: PrismaTransactionClient = this.prisma,
  ): Promise<CompanyTag[]> {
    if (names.length === 0) {
      return [];
    }

    const uniqueNames = [
      ...new Set(names.map((name) => name.trim()).filter(Boolean)),
    ];

    return Promise.all(
      uniqueNames.map((name) =>
        client.companyTag.upsert({
          where: { organizationId_name: { organizationId, name } },
          update: {},
          create: { organizationId, createdById, name },
        }),
      ),
    );
  }
}
