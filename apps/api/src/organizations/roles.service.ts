import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaTransactionClient } from '../prisma/prisma.service';
import { RolesRepository } from './roles.repository';

export const SYSTEM_ROLES = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
} as const;

@Injectable()
export class RolesService {
  constructor(private readonly rolesRepository: RolesRepository) {}

  /**
   * Looks up a seeded system Role by name. Throws — loudly, with a
   * specific, actionable message — rather than silently returning null,
   * because a missing system Role means the database was never seeded
   * (prisma/seed.ts) and every registration would otherwise fail with a
   * confusing null-reference error deep in a transaction.
   */
  async getByNameOrThrow(
    name: string,
    client?: PrismaTransactionClient,
  ): Promise<Role> {
    const role = await this.rolesRepository.findByName(name, client);
    if (!role) {
      throw new InternalServerErrorException(
        `Required system role "${name}" was not found. Has the database been seeded? Run: pnpm db:seed`,
      );
    }
    return role;
  }
}
