import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersRepository } from './users.repository';

@Module({
  providers: [UsersService, UsersRepository],
  // Only UsersService is exported — UsersRepository stays private to this
  // module. Other modules depend on User *behavior* (createUser,
  // verifyPassword), never on Prisma access to the users table directly.
  exports: [UsersService],
})
export class UsersModule {}
