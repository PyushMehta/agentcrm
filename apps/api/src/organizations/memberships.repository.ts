import { Injectable } from '@nestjs/common';
import {
  Membership,
  Organization,
  Permission,
  Role,
  User,
} from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

export interface CreateMembershipData {
  userId: string;
  organizationId: string;
  roleId: string;
}

/** The full authorization context for one Membership, loaded in a single
 * query — User, Organization, Role, and the Role's Permissions. This is
 * exactly what JwtStrategy needs to resolve a request's live context
 * (see docs/AUTHENTICATION.md §8) without a second round-trip. */
export type MembershipWithContext = Membership & {
  user: User;
  organization: Organization;
  role: Role & { rolePermissions: { permission: Permission }[] };
};

const CONTEXT_INCLUDE = {
  user: true,
  organization: true,
  role: { include: { rolePermissions: { include: { permission: true } } } },
} as const;

@Injectable()
export class MembershipsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: CreateMembershipData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Membership> {
    return client.membership.create({ data });
  }

  findByUserAndOrganization(
    userId: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<MembershipWithContext | null> {
    return client.membership.findFirst({
      where: { userId, organizationId, deletedAt: null },
      include: CONTEXT_INCLUDE,
    });
  }

  findAllForUser(
    userId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<MembershipWithContext[]> {
    return client.membership.findMany({
      where: { userId, deletedAt: null },
      include: CONTEXT_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Sprint 4 addition — used by OrganizationsController's member-list
   * endpoint, itself added to populate the Activities "filter by User"
   * and "mention a teammate" pickers on the frontend. The inverse of
   * findAllForUser: all live Memberships *within* one Organization,
   * rather than all Organizations a User belongs to. */
  findAllForOrganization(
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<MembershipWithContext[]> {
    return client.membership.findMany({
      where: { organizationId, deletedAt: null },
      include: CONTEXT_INCLUDE,
      orderBy: { user: { name: 'asc' } },
    });
  }
}
