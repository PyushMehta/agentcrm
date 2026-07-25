import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { RefreshToken } from '@prisma/client';
import { EnvironmentVariables } from '../../config/env.validation';
import { PrismaTransactionClient } from '../../prisma/prisma.service';
import { RefreshTokensRepository } from '../repositories/refresh-tokens.repository';

export interface RequestMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface IssuedRefreshToken {
  rawToken: string;
  family: string;
  expiresAt: Date;
}

/**
 * The one deliberately stateful piece of the auth model — see
 * docs/AUTHENTICATION.md §5. Owns generation, hashing, rotation, and
 * reuse-detection for refresh tokens.
 *
 * Hashing note: refresh tokens use SHA-256, not bcrypt. bcrypt's
 * deliberate slowness defends against brute-forcing a low-entropy,
 * human-chosen secret (a password) — it's the wrong tool for a
 * high-entropy (256-bit), machine-generated, opaque token, where a fast
 * cryptographic hash is both sufficient and appropriate (refresh
 * happens far more often than a login, and doesn't need artificial
 * slowness to be secure).
 */
@Injectable()
export class RefreshTokenService {
  constructor(
    private readonly refreshTokensRepository: RefreshTokensRepository,
    private readonly configService: ConfigService<EnvironmentVariables, true>,
  ) {}

  private hash(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private generateRawToken(): string {
    return randomBytes(32).toString('hex');
  }

  private ttlFromNow(): Date {
    const days = this.configService.get('JWT_REFRESH_TTL_DAYS', {
      infer: true,
    });
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  /** Issues the first token in a new rotation family — i.e. a new login. */
  async issue(
    input: { userId: string; organizationId: string } & RequestMeta,
    client?: PrismaTransactionClient,
  ): Promise<IssuedRefreshToken> {
    const rawToken = this.generateRawToken();
    const family = randomUUID();
    const expiresAt = this.ttlFromNow();

    await this.refreshTokensRepository.create(
      {
        userId: input.userId,
        organizationId: input.organizationId,
        tokenHash: this.hash(rawToken),
        family,
        expiresAt,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
      },
      client,
    );

    return { rawToken, family, expiresAt };
  }

  /**
   * Validates a presented refresh token and, if valid, rotates it:
   * revokes the current record and issues a new one in the same family.
   * Throws on reuse of an already-rotated token — and revokes the entire
   * family when that happens, per docs/AUTHENTICATION.md §5.
   */
  async rotate(
    rawToken: string,
    meta: RequestMeta,
  ): Promise<
    IssuedRefreshToken & Pick<RefreshToken, 'userId' | 'organizationId'>
  > {
    const tokenHash = this.hash(rawToken);
    const existing =
      await this.refreshTokensRepository.findByTokenHash(tokenHash);

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    if (existing.revokedAt) {
      await this.refreshTokensRepository.revokeFamily(existing.family);
      throw new UnauthorizedException(
        'This session was already used and has been revoked for security. Please log in again.',
      );
    }

    if (existing.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Session expired. Please log in again.');
    }

    await this.refreshTokensRepository.revoke(existing.id);

    const rawNextToken = this.generateRawToken();
    const expiresAt = this.ttlFromNow();
    await this.refreshTokensRepository.create({
      userId: existing.userId,
      organizationId: existing.organizationId,
      tokenHash: this.hash(rawNextToken),
      family: existing.family,
      expiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    return {
      rawToken: rawNextToken,
      family: existing.family,
      expiresAt,
      userId: existing.userId,
      organizationId: existing.organizationId,
    };
  }

  /** Single-session logout — see docs/AUTHENTICATION.md §14. */
  async revoke(rawToken: string): Promise<void> {
    const tokenHash = this.hash(rawToken);
    const existing =
      await this.refreshTokensRepository.findByTokenHash(tokenHash);
    if (existing && !existing.revokedAt) {
      await this.refreshTokensRepository.revoke(existing.id);
    }
  }

  /** "Log out everywhere" / forced re-auth after a security-sensitive
   * change. Not yet wired to a route in Sprint 1 (no password reset
   * endpoint exists to trigger it from) — exposed for Sprint 2. */
  revokeAllForUser(userId: string): Promise<{ count: number }> {
    return this.refreshTokensRepository.revokeAllForUser(userId);
  }
}
