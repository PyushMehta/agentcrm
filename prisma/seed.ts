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
// many-to-many relationship end to end. No route enforces any of these
// yet (PermissionsGuard is foundation-only in Sprint 1); this is schema
// groundwork for the CRM feature modules that will declare real
// requirements against it.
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
] as const;

const ROLE_PERMISSIONS: Record<(typeof ROLES)[number]['name'], string[]> = {
  OWNER: [
    'organization:manage',
    'organization:delete',
    'members:invite',
    'members:remove',
  ],
  ADMIN: ['organization:manage', 'members:invite', 'members:remove'],
  MEMBER: [],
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
