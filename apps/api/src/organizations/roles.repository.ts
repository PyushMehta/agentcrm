import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

/**
 * Read-only in Sprint 1 — Roles are seeded (prisma/seed.ts), never
 * user-created. See docs/02_DATABASE.md §2: Role stays a global lookup
 * table until custom Roles become real Future Scope work.
 */
@Injectable()
export class RolesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByName(
    name: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Role | null> {
    return client.role.findUnique({ where: { name } });
  }
}
