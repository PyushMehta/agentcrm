import { AuthenticatedUser } from '../interfaces/jwt-payload.interface';

/**
 * GET /auth/me needs no extra database call: JwtStrategy already
 * resolved the full, live (user, membership, organization, role) context
 * for this request (see docs/AUTHENTICATION.md §8) — this DTO just
 * reshapes what's already on `request.user` for the response.
 */
export class MeResponseDto {
  user!: {
    id: string;
    email: string;
    name: string;
    emailVerifiedAt: Date | null;
    createdAt: Date;
  };
  organization!: {
    id: string;
    name: string;
    slug: string;
  };
  role!: string;

  static fromAuthenticatedUser(authUser: AuthenticatedUser): MeResponseDto {
    const dto = new MeResponseDto();
    dto.user = {
      id: authUser.userId,
      email: authUser.email,
      name: authUser.name,
      emailVerifiedAt: authUser.emailVerifiedAt,
      createdAt: authUser.createdAt,
    };
    dto.organization = {
      id: authUser.organizationId,
      name: authUser.organizationName,
      slug: authUser.organizationSlug,
    };
    dto.role = authUser.role;
    return dto;
  }
}
