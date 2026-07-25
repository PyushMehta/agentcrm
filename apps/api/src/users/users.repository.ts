import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

export interface CreateUserData {
  email: string;
  passwordHash: string;
  name: string;
}

/**
 * The only class in the Users feature permitted to talk to Prisma — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). UsersService depends on this
 * interface, not on PrismaClient directly.
 */
@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(
    email: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<User | null> {
    return client.user.findUnique({ where: { email } });
  }

  findById(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<User | null> {
    return client.user.findFirst({ where: { id, deletedAt: null } });
  }

  create(
    data: CreateUserData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<User> {
    return client.user.create({ data });
  }

  updatePasswordHash(
    id: string,
    passwordHash: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<User> {
    return client.user.update({ where: { id }, data: { passwordHash } });
  }
}
