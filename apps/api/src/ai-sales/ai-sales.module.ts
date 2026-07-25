import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { DealsModule } from '../deals/deals.module';
import { PipelinesModule } from '../pipelines/pipelines.module';
import { ContactsModule } from '../contacts/contacts.module';
import { ActivitiesModule } from '../activities/activities.module';
import { AiModule } from '../ai/ai.module';
import { AiSalesController } from './ai-sales.controller';
import { SalesAssistantService } from './sales-assistant.service';

/**
 * Sprint 8 (AI Sales Assistant). Same shape as `AiSummaryModule`
 * (Sprint 7): one-directional imports of the domain modules it reads
 * from plus `AiModule`, nothing depends back on this module, so no
 * `forwardRef` is needed. Its own `ThrottlerModule.forRoot` (distinct
 * name from `AiSummaryModule`'s `'ai-summary'` limiter) scopes rate
 * limiting to `AiSalesController` only — the rest of the app is
 * unaffected, same reasoning as Sprint 7's.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot([{ name: 'ai-sales', ttl: 60_000, limit: 20 }]),
    DealsModule,
    PipelinesModule,
    ContactsModule,
    ActivitiesModule,
    AiModule,
  ],
  controllers: [AiSalesController],
  providers: [SalesAssistantService],
})
export class AiSalesModule {}
