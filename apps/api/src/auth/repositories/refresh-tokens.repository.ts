import { Injectable } from '@nestjs/common';
import { RefreshToken } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

export interface CreateRefreshTokenData {
  userId: string;
  organizationId: string;
  tokenHash: string;
  family: string;
  expiresAt: Date;
  userAgent?: string;
  ipAddress?: string;
}

@Injectable()
export class RefreshTokensRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: CreateRefreshTokenData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<RefreshToken> {
    return client.refreshToken.create({ data });
  }

  findByTokenHash(
    tokenHash: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<RefreshToken | null> {
    return client.refreshToken.findUnique({ where: { tokenHash } });
  }

  revoke(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<RefreshToken> {
    return client.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  /** Reuse detection: an already-rotated token was presented again — the
   * entire rotation chain is compromised. See docs/AUTHENTICATION.md §5. */
  revokeFamily(family: string, client: PrismaTransactionClient = this.prisma) {
    return client.refreshToken.updateMany({
      where: { family, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** "Log out everywhere" — see docs/AUTHENTICATION.md §14. */
  revokeAllForUser(
    userId: string,
    client: PrismaTransactionClient = this.prisma,
  ) {
    return client.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
