/**
 * JSON-Schema-flavored description of one tool parameter — deliberately a
 * small subset (not a full JSON Schema implementation) since nothing
 * validates against it yet. A future sprint that wires up real function
 * calling would run a model's tool-call arguments through validation
 * built from exactly this shape (see docs/04_ARCHITECTURE.md §7 "Tool
 * Calling" — "arguments are untrusted input, validated before execution").
 */
export interface ToolParameterSchema {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;
  required?: boolean;
  enum?: string[];
}

/**
 * A single entry in the Tool Registry: the declarative catalog of every
 * function the AI is allowed to call once tool calling is implemented.
 * This is metadata only — deliberately no `execute` field. Sprint 6 does
 * not execute tools, so there is nothing here that *could* run a tool
 * even by accident; a future sprint adds execution as its own reviewed
 * change, not a quiet capability smuggled in as a callback on this object.
 *
 * `requiredPermission` mirrors the `resource:action` RBAC permission
 * strings already used by PermissionsGuard (see
 * apps/api/src/auth/decorators/permissions.decorator.ts, e.g.
 * `'organization:delete'`) — the intent is that a
 * future tool executor enforces "the AI agent has no standing authority
 * of its own; it can only do what the user it's acting on behalf of
 * could do directly" (docs/04_ARCHITECTURE.md §7) using the same
 * permission model as every other write path, not a parallel one.
 */
export interface ToolDefinition {
  name: string;
  description: string;
  category: 'read' | 'write';
  parameters: Record<string, ToolParameterSchema>;
  requiredPermission: string;
}
