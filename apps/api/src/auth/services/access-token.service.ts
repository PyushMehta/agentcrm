import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { JwtPayload } from '../interfaces/jwt-payload.interface';

/**
 * Thin wrapper around @nestjs/jwt scoped to exactly what an access token
 * needs — see docs/AUTHENTICATION.md §4. Signing options (RS256 keys,
 * expiry) are configured once, globally, in AuthModule's JwtModule
 * registration; this service only shapes the payload.
 */
@Injectable()
export class AccessTokenService {
  constructor(private readonly jwtService: JwtService) {}

  sign(claims: {
    userId: string;
    organizationId: string;
    role: string;
  }): string {
    const payload: JwtPayload = {
      sub: claims.userId,
      org: claims.organizationId,
      role: claims.role,
      jti: randomUUID(),
    };
    return this.jwtService.sign(payload);
  }
}
