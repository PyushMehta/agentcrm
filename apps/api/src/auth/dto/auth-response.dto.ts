import { UserProfileDto } from '../../users/dto/user-profile.dto';
import { OrganizationProfileDto } from '../../organizations/dto/organization-profile.dto';

/**
 * Returned by register/login/refresh. Notably absent: the refresh token —
 * it's set as an httpOnly cookie (see AuthController), never exposed in a
 * JSON body where client-side JavaScript could read it. See
 * docs/AUTHENTICATION.md §18.
 */
export class AuthResponseDto {
  accessToken!: string;
  user!: UserProfileDto;
  organization!: OrganizationProfileDto;
  role!: string;
}
