import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/**
 * @Global so every feature module's Repository can inject PrismaService
 * without each feature module re-importing PrismaModule. The database
 * connection is app-wide infrastructure, not a per-feature concern.
 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
