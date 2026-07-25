import { Injectable } from '@nestjs/common';
import { PrismaTransactionClient } from '../prisma/prisma.service';
import {
  MembershipsRepository,
  MembershipWithContext,
} from './memberships.repository';

@Injectable()
export class MembershipsService {
  constructor(private readonly membershipsRepository: MembershipsRepository) {}

  create(
    input: { userId: string; organizationId: string; roleId: string },
    client?: PrismaTransactionClient,
  ) {
    return this.membershipsRepository.create(input, client);
  }

  findByUserAndOrganization(
    userId: string,
    organizationId: string,
    client?: PrismaTransactionClient,
  ): Promise<MembershipWithContext | null> {
    return this.membershipsRepository.findByUserAndOrganization(
      userId,
      organizationId,
      client,
    );
  }

  findAllForUser(
    userId: string,
    client?: PrismaTransactionClient,
  ): Promise<MembershipWithContext[]> {
    return this.membershipsRepository.findAllForUser(userId, client);
  }

  findAllForOrganization(
    organizationId: string,
    client?: PrismaTransactionClient,
  ): Promise<MembershipWithContext[]> {
    return this.membershipsRepository.findAllForOrganization(
      organizationId,
      client,
    );
  }
}
