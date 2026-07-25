import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';

/**
 * Foundation only, per this sprint's explicit scope — see
 * docs/AUTHENTICATION.md §7. The mechanism is complete and correct: if a
 * route declares `@RequirePermissions(...)`, this guard checks the
 * caller's resolved Permission set (populated by JwtStrategy from the
 * Role <-> Permission seed data) and rejects if any are missing. No
 * Sprint 1 route declares a requirement, so in practice this guard is a
 * no-op today — it activates the moment a CRM feature module needs it,
 * with no changes required here.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const granted = new Set(request.user.permissions);
    const missing = requiredPermissions.filter(
      (permission) => !granted.has(permission),
    );

    if (missing.length > 0) {
      throw new ForbiddenException(
        `Missing required permission(s): ${missing.join(', ')}.`,
      );
    }

    return true;
  }
}
