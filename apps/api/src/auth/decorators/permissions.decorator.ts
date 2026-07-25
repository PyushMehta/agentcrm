import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';

/**
 * Declares which Permission keys a route requires, e.g.
 * `@RequirePermissions('organization:delete')`. Read by PermissionsGuard.
 *
 * Foundation only in Sprint 1, per the task scope: the schema
 * (Permission, RolePermission), the seed data, and this decorator/guard
 * pair all exist and work, but no Sprint 1 route declares a requirement —
 * there's no CRM feature yet whose access needs to be that granular. This
 * is intentionally exercised for the first time by a CRM feature module,
 * not invented ahead of a real requirement.
 */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
