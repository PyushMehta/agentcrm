import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Sprint 1 implements only the "create a new Organization" registration
 * path from docs/AUTHENTICATION.md §2 (Create Organization → Create User
 * → Assign Owner role → Create Membership → Issue Tokens). The
 * invitation-based join path is deferred — see this module's README notes
 * / the Sprint 2 recommendations in the implementation report.
 */
export class RegisterDto {
  @IsString()
  @MinLength(2, { message: 'Organization name must be at least 2 characters.' })
  @MaxLength(100)
  organizationName!: string;

  @IsString()
  @MinLength(2, { message: 'Name must be at least 2 characters.' })
  @MaxLength(100)
  name!: string;

  @IsEmail({}, { message: 'A valid email address is required.' })
  @MaxLength(255)
  email!: string;

  // Length over forced complexity — see docs/AUTHENTICATION.md §6.
  @IsString()
  @MinLength(12, { message: 'Password must be at least 12 characters.' })
  @MaxLength(128)
  password!: string;
}
