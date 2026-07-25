import { Injectable, UnauthorizedException } from '@nestjs/common';
import { Organization, User } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from '../../users/users.service';
import { UserProfileDto } from '../../users/dto/user-profile.dto';
import { OrganizationsService } from '../../organizations/organizations.service';
import { OrganizationProfileDto } from '../../organizations/dto/organization-profile.dto';
import { MembershipsService } from '../../organizations/memberships.service';
import { RolesService, SYSTEM_ROLES } from '../../organizations/roles.service';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { AuthResponseDto } from '../dto/auth-response.dto';
import { AccessTokenService } from './access-token.service';
import { RefreshTokenService, RequestMeta } from './refresh-token.service';

export interface AuthSessionResult {
  authResponse: AuthResponseDto;
  rawRefreshToken: string;
  refreshTokenExpiresAt: Date;
}

/**
 * Orchestrates the register/login/refresh/logout flows described in
 * docs/AUTHENTICATION.md §2/§3/§5/§14. Owns no data access of its own —
 * every read/write is delegated to a feature service (Users,
 * Organizations, Memberships, Roles) or a token service. The one
 * exception is PrismaService, injected solely to open the transaction
 * boundary for registration's multi-table write; every actual query
 * inside that transaction still goes through a Repository via the
 * service methods below, parameterized with the transaction client.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly organizationsService: OrganizationsService,
    private readonly membershipsService: MembershipsService,
    private readonly rolesService: RolesService,
    private readonly accessTokenService: AccessTokenService,
    private readonly refreshTokenService: RefreshTokenService,
  ) {}

  /**
   * Sprint 1 implements only the "create a new Organization" path from
   * docs/AUTHENTICATION.md §2 — Create Organization → Create User →
   * Assign Owner role → Create Membership → Issue Tokens, exactly as
   * specified. All four writes happen in one transaction: a failure at
   * any step must not leave an orphaned Organization or User behind.
   */
  async register(
    dto: RegisterDto,
    meta: RequestMeta,
  ): Promise<AuthSessionResult> {
    const { user, organization, roleName } = await this.prisma.$transaction(
      async (tx) => {
        const newOrganization =
          await this.organizationsService.createWithUniqueSlug(
            dto.organizationName,
            tx,
          );

        const newUser = await this.usersService.createUser(
          { email: dto.email, password: dto.password, name: dto.name },
          tx,
        );

        const ownerRole = await this.rolesService.getByNameOrThrow(
          SYSTEM_ROLES.OWNER,
          tx,
        );

        await this.membershipsService.create(
          {
            userId: newUser.id,
            organizationId: newOrganization.id,
            roleId: ownerRole.id,
          },
          tx,
        );

        return {
          user: newUser,
          organization: newOrganization,
          roleName: ownerRole.name,
        };
      },
    );

    return this.issueSession(user, organization, roleName, meta);
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<AuthSessionResult> {
    const user = await this.usersService.findByEmail(dto.email);

    // Same generic failure for "no such user" and "wrong password" —
    // deliberately indistinguishable to the caller. See
    // docs/AUTHENTICATION.md §3/§18/§19 (enumeration protection).
    const invalidCredentials = () =>
      new UnauthorizedException('Invalid email or password.');

    if (!user) {
      throw invalidCredentials();
    }

    const passwordValid = await this.usersService.verifyPassword(
      user,
      dto.password,
    );
    if (!passwordValid) {
      throw invalidCredentials();
    }

    const memberships = await this.membershipsService.findAllForUser(user.id);

    // Sprint 1 has no invite-based join flow (see RegisterDto), so a user
    // has exactly one membership today. Defensively resolving "most
    // recent" rather than "first" keeps this correct the moment Sprint 2
    // adds a second way to join an Organization — see
    // docs/AUTHENTICATION.md §3 for the full multi-org selection design
    // that's deferred until then.
    const membership = memberships[memberships.length - 1];
    if (!membership) {
      // Should be unreachable — registration always creates exactly one
      // membership — but this is a real invariant violation if it ever
      // happens, not a credentials problem. Fail loudly, not silently.
      throw new UnauthorizedException(
        'This account has no organization membership.',
      );
    }

    return this.issueSession(
      user,
      membership.organization,
      membership.role.name,
      meta,
    );
  }

  async refresh(
    rawRefreshToken: string,
    meta: RequestMeta,
  ): Promise<AuthSessionResult> {
    const rotated = await this.refreshTokenService.rotate(
      rawRefreshToken,
      meta,
    );

    const membership = await this.membershipsService.findByUserAndOrganization(
      rotated.userId,
      rotated.organizationId,
    );

    // The refresh token itself was valid, but the membership it points at
    // is gone (removed from the org, org deleted, user deleted) — refresh
    // re-validates the live relationship exactly like every other
    // authenticated request does. See docs/AUTHENTICATION.md §8.
    if (!membership) {
      throw new UnauthorizedException('This session is no longer valid.');
    }

    const accessToken = this.accessTokenService.sign({
      userId: membership.userId,
      organizationId: membership.organizationId,
      role: membership.role.name,
    });

    return {
      authResponse: {
        accessToken,
        user: UserProfileDto.fromEntity(membership.user),
        organization: OrganizationProfileDto.fromEntity(
          membership.organization,
        ),
        role: membership.role.name,
      },
      rawRefreshToken: rotated.rawToken,
      refreshTokenExpiresAt: rotated.expiresAt,
    };
  }

  /**
   * Single-session logout — revokes only the session this refresh token
   * belongs to. The current access token remains valid until it
   * naturally expires (minutes); see docs/AUTHENTICATION.md §14 for why
   * that's an accepted, explicit tradeoff rather than an oversight.
   * Silently no-ops if no refresh token was presented — logging out an
   * already-logged-out session isn't an error.
   */
  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }
    await this.refreshTokenService.revoke(rawRefreshToken);
  }

  private async issueSession(
    user: User,
    organization: Organization,
    role: string,
    meta: RequestMeta,
  ): Promise<AuthSessionResult> {
    const accessToken = this.accessTokenService.sign({
      userId: user.id,
      organizationId: organization.id,
      role,
    });

    const refreshToken = await this.refreshTokenService.issue({
      userId: user.id,
      organizationId: organization.id,
      ...meta,
    });

    return {
      authResponse: {
        accessToken,
        user: UserProfileDto.fromEntity(user),
        organization: OrganizationProfileDto.fromEntity(organization),
        role,
      },
      rawRefreshToken: refreshToken.rawToken,
      refreshTokenExpiresAt: refreshToken.expiresAt,
    };
  }
}
