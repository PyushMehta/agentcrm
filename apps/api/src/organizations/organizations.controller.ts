import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { MembershipsService } from './memberships.service';
import { OrganizationMemberDto } from './dto/organization-member.dto';

/**
 * Sprint 4 addition. OrganizationsModule previously had no HTTP surface
 * at all — Organization/Membership data was only ever read internally
 * (e.g. by AuthService). This single endpoint exists because the
 * Activities module needs a way to populate "filter by User" and
 * "@-mention a teammate" pickers, and there was no existing way to list
 * an Organization's members. Same enforcement posture as every other
 * controller: the Organization comes from `@CurrentUser()`, never from
 * client input.
 */
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly membershipsService: MembershipsService) {}

  @Get('members')
  async listMembers(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrganizationMemberDto[]> {
    const memberships = await this.membershipsService.findAllForOrganization(
      user.organizationId,
    );
    return memberships.map((membership) =>
      OrganizationMemberDto.fromMembership(membership),
    );
  }
}
