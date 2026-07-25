import type { OrganizationMember as OrganizationMemberShape } from '@agentcrm/types';
import type { MembershipWithContext } from '../memberships.repository';

/**
 * Sprint 4 addition — the response shape for GET /organizations/members,
 * added specifically to populate the Activities module's "filter by
 * User" and "mention a teammate" pickers on the frontend (there was
 * previously no endpoint exposing an Organization's member list at all).
 * Deliberately minimal: no Role/Permission detail, since the only
 * consumer needs "who can I pick," not an admin member-management view.
 */
export class OrganizationMemberDto implements OrganizationMemberShape {
  id!: string;
  name!: string;
  email!: string;

  static fromMembership(
    membership: MembershipWithContext,
  ): OrganizationMemberDto {
    const dto = new OrganizationMemberDto();
    dto.id = membership.user.id;
    dto.name = membership.user.name;
    dto.email = membership.user.email;
    return dto;
  }
}
