// AgentCRM — Prisma seed script.
//
// Seeds the system-defined Roles and a minimal Permission set (with their
// RolePermission links). This is required, not optional data: the
// registration flow assigns the "OWNER" Role by name, and that row must
// exist before the first user ever registers. Idempotent — safe to run
// against a database that's already seeded (every write is an upsert).
//
// Run via `pnpm db:seed`, or automatically after `pnpm db:migrate`
// (Prisma runs the configured seed command after every `migrate dev`).

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Sprint 1 ships a fixed Role set — OWNER (the Organization's sole
// billing/deletion authority, see docs/AUTHENTICATION.md §8), ADMIN, and
// MEMBER. Custom Roles are explicit Future Scope (docs/01_PRD.md §11).
const ROLES = [
  {
    name: 'OWNER',
    description: 'Full control, including billing and organization deletion.',
  },
  { name: 'ADMIN', description: 'Manage members and organization settings.' },
  { name: 'MEMBER', description: 'Standard member with baseline access.' },
] as const;

// A minimal Permission set — enough to prove the Role <-> Permission
// many-to-many relationship end to end. No route enforced any of these
// directly (PermissionsGuard was foundation-only through Sprint 11); the
// CRM-resource keys below (`contact:read`, `deal:write`, etc.) were laid
// down as schema groundwork back in Sprint 6 for exactly this moment —
// see apps/api/src/ai/interfaces/tool-definition.interface.ts's
// `requiredPermission` doc comment — and are exercised for the first
// time by Sprint 12's Tool Executor, which checks a caller's resolved
// Permission set against a tool's `requiredPermission` before ever
// calling a Service. See README.md "AI Agent (Tool Calling)
// §Permissions" for why every seeded Role is granted all of them by
// default: no direct REST endpoint in this app enforces per-resource
// permissions today (Contacts/Companies/Deals/Activities/Pipelines are
// all reachable by any Organization member, gated only by tenant
// scoping), so the agent's tool-calling path deliberately starts with
// the SAME effective access a member already has through the UI —
// granting it here proves the enforcement mechanism is real and live
// (verifiable by revoking a permission from a Role and re-testing) without
// silently making the agent more restrictive than direct REST access.
const PERMISSIONS = [
  { key: 'organization:manage', description: 'Update organization settings.' },
  { key: 'organization:delete', description: 'Delete the organization.' },
  {
    key: 'members:invite',
    description: 'Invite new members to the organization.',
  },
  {
    key: 'members:remove',
    description: 'Remove members from the organization.',
  },
  { key: 'contact:read', description: 'Read Contacts.' },
  { key: 'contact:write', description: 'Create or update Contacts.' },
  { key: 'company:read', description: 'Read Companies.' },
  { key: 'company:write', description: 'Create or update Companies.' },
  { key: 'deal:read', description: 'Read Deals.' },
  { key: 'deal:write', description: 'Create or update Deals.' },
  { key: 'activity:read', description: 'Read Activities.' },
  { key: 'activity:write', description: 'Create Activities.' },
  { key: 'pipeline:read', description: 'Read Pipelines and Stages.' },
  { key: 'crm:search', description: 'Full-text search across CRM records.' },
] as const;

const CRM_PERMISSIONS = [
  'contact:read',
  'contact:write',
  'company:read',
  'company:write',
  'deal:read',
  'deal:write',
  'activity:read',
  'activity:write',
  'pipeline:read',
  'crm:search',
];

const ROLE_PERMISSIONS: Record<(typeof ROLES)[number]['name'], string[]> = {
  OWNER: [
    'organization:manage',
    'organization:delete',
    'members:invite',
    'members:remove',
    ...CRM_PERMISSIONS,
  ],
  ADMIN: [
    'organization:manage',
    'members:invite',
    'members:remove',
    ...CRM_PERMISSIONS,
  ],
  // Every seeded Role — including MEMBER, which previously had none —
  // gets full CRM read/write access, matching every Contacts/Companies/
  // Deals/Activities/Pipelines Controller's actual current behavior (no
  // route restricts by Role today). See the PERMISSIONS comment above.
  MEMBER: [...CRM_PERMISSIONS],
};

async function main() {
  for (const role of ROLES) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
  }

  for (const permission of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      update: { description: permission.description },
      create: permission,
    });
  }

  for (const [roleName, permissionKeys] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.findUniqueOrThrow({
      where: { name: roleName },
    });

    for (const key of permissionKeys) {
      const permission = await prisma.permission.findUniqueOrThrow({
        where: { key },
      });

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: role.id, permissionId: permission.id },
        },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
    }
  }

  console.log(
    'Seed complete: roles, permissions, and role-permission links are up to date.',
  );
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
