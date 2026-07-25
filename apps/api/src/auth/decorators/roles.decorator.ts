import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Declares which Role names may access a route, e.g. `@Roles('OWNER')`.
 * Read by RolesGuard. No route uses this in Sprint 1 (register/login/
 * refresh/logout/me are either public or open to any authenticated
 * member) — it exists as working, ready infrastructure for the first
 * Sprint 2 route that needs it (e.g. "only OWNER may delete an
 * Organization").
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
