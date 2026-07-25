import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { EnvironmentVariables } from '../../config/env.validation';
import { MembershipsService } from '../../organizations/memberships.service';
import {
  AuthenticatedUser,
  JwtPayload,
} from '../interfaces/jwt-payload.interface';

/**
 * Verifies the access token's signature/expiry (Passport's job, via the
 * options below) and then resolves the LIVE authorization context for the
 * (user, organization) pair the token claims — not just trusting the
 * token's `role` claim as still current.
 *
 * This is where docs/AUTHENTICATION.md §9's separate "OrganizationGuard"
 * concept is implemented: rather than a fourth guard class, the live
 * membership check happens here, in the one place NestJS's Passport
 * integration is already designed for "given a valid token, resolve and
 * attach the authenticated context, throwing if invalid." Fewer moving
 * parts, same guarantee.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService<EnvironmentVariables, true>,
    private readonly membershipsService: MembershipsService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get('JWT_PUBLIC_KEY', { infer: true }),
      algorithms: ['RS256'],
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const membership = await this.membershipsService.findByUserAndOrganization(
      payload.sub,
      payload.org,
    );

    // Covers: the user was removed from the Organization, the Organization
    // or User was soft-deleted, or the token's org claim never matched a
    // real membership — all treated identically, per docs/AUTHENTICATION.md
    // §1 ("fail closed... ambiguity never resolves in the requester's
    // favor").
    if (!membership) {
      throw new UnauthorizedException(
        'This session is no longer valid for the requested organization.',
      );
    }

    return {
      userId: membership.user.id,
      email: membership.user.email,
      name: membership.user.name,
      emailVerifiedAt: membership.user.emailVerifiedAt,
      createdAt: membership.user.createdAt,
      membershipId: membership.id,
      organizationId: membership.organization.id,
      organizationName: membership.organization.name,
      organizationSlug: membership.organization.slug,
      role: membership.role.name,
      permissions: membership.role.rolePermissions.map(
        (rp) => rp.permission.key,
      ),
    };
  }
}
