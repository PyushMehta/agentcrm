import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

export interface CreateOrganizationData {
  name: string;
  slug: string;
}

@Injectable()
export class OrganizationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findBySlug(
    slug: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Organization | null> {
    return client.organization.findUnique({ where: { slug } });
  }

  findById(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Organization | null> {
    return client.organization.findFirst({ where: { id, deletedAt: null } });
  }

  create(
    data: CreateOrganizationData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Organization> {
    return client.organization.create({ data });
  }
}
