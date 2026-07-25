import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { ToolDefinition } from '../ai/interfaces/tool-definition.interface';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import type { ValidatedToolArguments } from './interfaces/validated-tool-call.interface';

// A conservative heuristic, not a full UUID validator: every entity-
// reference parameter in this codebase's tool definitions is named
// with an `Id` suffix (contactId, dealId, pipelineId, ...), matching
// this app's own naming convention everywhere else (see every
// `IsUUID('4', ...)`-decorated DTO field). Catching an obviously
// malformed id here — before ever reaching a Service/Prisma call — is
// what "typed" validation means for this parameter shape specifically.
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates a proposed tool call — never trusts model-produced
 * arguments. Two independent checks, both required before a tool may
 * run:
 *
 * 1. **Permission** — the caller's resolved Permission set (from
 *    `AuthenticatedUser.permissions`, itself resolved live from the
 *    caller's Role — see `JwtStrategy`) must include the tool's
 *    `requiredPermission`. The AI agent has no standing authority of
 *    its own; it can only do what the user it's acting on behalf of
 *    could already do — same posture docs/04_ARCHITECTURE.md §7
 *    describes for tool calling in general.
 * 2. **Argument shape** — every parameter the tool declares is checked
 *    against its declared `type`/`required`/`enum`; any key in the raw
 *    arguments NOT declared by the tool is silently dropped, never
 *    passed through. Entity-reference parameters (any key ending in
 *    `Id`) are additionally checked to look like a real UUID.
 *
 * Deliberately does NOT check entity existence or Organization
 * ownership (e.g. "does this `dealId` actually belong to this
 * Organization") — that's already enforced by the exact Service methods
 * `ToolExecutorService` calls (e.g. `ActivitiesService.create`'s own
 * `assertBelongsToOrganization` checks), and re-implementing it here
 * would be exactly the kind of duplicated CRM logic the sprint brief's
 * "Business Services MUST remain the only place where CRM logic exists"
 * rules out. A tool call that references a foreign/nonexistent entity
 * still fails safely — as a `NotFoundException` the executor's own
 * try/catch turns into a graceful `ToolExecutionResult`, never a
 * successful write.
 */
@Injectable()
export class ToolValidationService {
  validate(
    tool: ToolDefinition,
    rawArguments: Record<string, unknown>,
    user: AuthenticatedUser,
  ): ValidatedToolArguments {
    if (!user.permissions.includes(tool.requiredPermission)) {
      throw new ForbiddenException(
        `Missing required permission "${tool.requiredPermission}" to call tool "${tool.name}".`,
      );
    }

    const validated: ValidatedToolArguments = {};

    for (const [name, schema] of Object.entries(tool.parameters)) {
      const value = rawArguments[name];

      if (value === undefined || value === null || value === '') {
        if (schema.required) {
          throw new BadRequestException(
            `Tool "${tool.name}" requires argument "${name}".`,
          );
        }
        continue;
      }

      if (name.endsWith('Id')) {
        if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
          throw new BadRequestException(
            `Argument "${name}" for tool "${tool.name}" must be a valid id.`,
          );
        }
        validated[name] = value;
        continue;
      }

      switch (schema.type) {
        case 'string': {
          if (typeof value !== 'string') {
            throw new BadRequestException(
              `Argument "${name}" for tool "${tool.name}" must be a string.`,
            );
          }
          if (schema.enum && !schema.enum.includes(value.toUpperCase())) {
            throw new BadRequestException(
              `Argument "${name}" for tool "${tool.name}" must be one of: ${schema.enum.join(', ')}.`,
            );
          }
          validated[name] = schema.enum ? value.toUpperCase() : value;
          break;
        }
        case 'number': {
          const num = typeof value === 'number' ? value : Number(value);
          if (typeof num !== 'number' || Number.isNaN(num)) {
            throw new BadRequestException(
              `Argument "${name}" for tool "${tool.name}" must be a number.`,
            );
          }
          validated[name] = num;
          break;
        }
        case 'boolean': {
          if (typeof value !== 'boolean') {
            throw new BadRequestException(
              `Argument "${name}" for tool "${tool.name}" must be a boolean.`,
            );
          }
          validated[name] = value;
          break;
        }
        default:
          // 'array'/'object' — no current tool declares either; reject
          // rather than silently accepting an unvalidated shape.
          throw new BadRequestException(
            `Argument "${name}" for tool "${tool.name}" has an unsupported type.`,
          );
      }
    }

    return validated;
  }
}
