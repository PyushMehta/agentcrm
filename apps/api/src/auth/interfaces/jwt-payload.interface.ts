/** The claims encoded into every access token. Deliberately minimal — see
 * docs/AUTHENTICATION.md §4: no Permissions, no PII beyond what's needed.
 * `role` is a name, re-resolved to live Permissions on every request by
 * JwtStrategy rather than trusted from the token. */
export interface JwtPayload {
  /** Subject — the User ID. */
  sub: string;
  /** Active Organization ID this token is scoped to. */
  org: string;
  /** The caller's Role name within that Organization, at issuance time. */
  role: string;
  /** Unique token ID — correlates this token to Audit Log entries. */
  jti: string;
}

/** JwtPayload plus the standard claims `@nestjs/jwt` adds automatically. */
export interface DecodedJwtPayload extends JwtPayload {
  iat: number;
  exp: number;
}

/** What JwtStrategy.validate() resolves and attaches to `request.user` —
 * the full, LIVE authorization context for this request, not just what
 * was in the token. See docs/AUTHENTICATION.md §8. */
export interface AuthenticatedUser {
  userId: string;
  email: string;
  name: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  membershipId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: string;
  permissions: string[];
}
