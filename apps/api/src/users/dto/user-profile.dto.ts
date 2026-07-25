import { User } from '@prisma/client';

/**
 * The shape of a User ever returned over the wire. Constructed explicitly
 * from a Prisma User rather than returning the entity directly — passing a
 * raw Prisma model straight through a controller is how a passwordHash
 * ends up in an API response by accident.
 */
export class UserProfileDto {
  id!: string;
  email!: string;
  name!: string;
  emailVerifiedAt!: Date | null;
  createdAt!: Date;

  static fromEntity(user: User): UserProfileDto {
    const dto = new UserProfileDto();
    dto.id = user.id;
    dto.email = user.email;
    dto.name = user.name;
    dto.emailVerifiedAt = user.emailVerifiedAt;
    dto.createdAt = user.createdAt;
    return dto;
  }
}
