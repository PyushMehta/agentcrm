import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/**
 * The subset of the Prisma Client usable inside `$transaction(...)`.
 * Repositories accept this type for any method that must participate in a
 * caller-managed transaction (e.g. registration's multi-table write),
 * defaulting to the injected PrismaService when no transaction is active.
 */
export type PrismaTransactionClient = PrismaService | Prisma.TransactionClient;

/**
 * Thin wrapper around the generated Prisma Client that hooks into Nest's
 * module lifecycle so the database connection opens when the app starts
 * and closes cleanly when it stops.
 *
 * This is the ONLY place in apps/api allowed to import PrismaClient —
 * every Repository depends on this service instead of instantiating its
 * own client, per docs/04_ARCHITECTURE.md §4 (Repositories are the only
 * layer permitted to talk to Prisma/PostgreSQL).
 *
 * Deferred in Sprint 0 because Prisma refuses to generate a client (and
 * ships no type declarations) for a schema with zero models — see
 * apps/api/src/app.module.ts history. Sprint 1's models make this class
 * possible for the first time.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Connected to PostgreSQL via Prisma');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
