import { Module } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { OrganizationsRepository } from './organizations.repository';
import { MembershipsService } from './memberships.service';
import { MembershipsRepository } from './memberships.repository';
import { RolesService } from './roles.service';
import { RolesRepository } from './roles.repository';

/**
 * Owns Organization lifecycle, Membership, and (read-only, seeded) Role
 * data — matching the module responsibility assigned in
 * docs/04_ARCHITECTURE.md §5 ("Organizations | Organization lifecycle,
 * membership, invitations"). Three focused services rather than one large
 * one, per Single Responsibility (docs/04_ARCHITECTURE.md §13).
 *
 * `controllers` was empty through Sprint 3 — this module had no HTTP
 * surface of its own. Sprint 4 adds OrganizationsController for exactly
 * one route (GET /organizations/members) — see its class comment.
 */
@Module({
  controllers: [OrganizationsController],
  providers: [
    OrganizationsService,
    OrganizationsRepository,
    MembershipsService,
    MembershipsRepository,
    RolesService,
    RolesRepository,
  ],
  exports: [OrganizationsService, MembershipsService, RolesService],
})
export class OrganizationsModule {}
