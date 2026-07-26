import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { DealsModule } from '../deals/deals.module';
import { ActivitiesModule } from '../activities/activities.module';
import { AiModule } from '../ai/ai.module';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { LeadsRepository } from './repositories/leads.repository';

/**
 * One-directional dependency on DealsModule (Deal linking on convert),
 * ActivitiesModule (recent-activity context for AI scoring), and
 * AiModule — same shape as `AiSummaryModule`'s imports. Nothing depends
 * back on this module, so no `forwardRef` is needed.
 *
 * `ThrottlerModule.forRoot` mirrors `AiSummaryModule`'s exact setup —
 * scoped to whatever controller in this module's injector tree applies
 * `@UseGuards(ThrottlerGuard)` (just `GET /ai/leads/:id/score`, see
 * LeadsController), not the module's other, non-AI routes.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot([
      { name: 'ai-lead-scoring', ttl: 60_000, limit: 20 },
    ]),
    DealsModule,
    ActivitiesModule,
    AiModule,
  ],
  controllers: [LeadsController],
  providers: [LeadsService, LeadsRepository],
})
export class LeadsModule {}
