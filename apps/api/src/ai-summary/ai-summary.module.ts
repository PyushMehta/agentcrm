import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ContactsModule } from '../contacts/contacts.module';
import { CompaniesModule } from '../companies/companies.module';
import { DealsModule } from '../deals/deals.module';
import { PipelinesModule } from '../pipelines/pipelines.module';
import { ActivitiesModule } from '../activities/activities.module';
import { AiModule } from '../ai/ai.module';
import { AiSummaryController } from './ai-summary.controller';
import { ContactSummaryService } from './contact-summary.service';
import { CompanySummaryService } from './company-summary.service';
import { DealSummaryService } from './deal-summary.service';
import { PipelineSummaryService } from './pipeline-summary.service';
import { ActivitySummaryService } from './activity-summary.service';

/**
 * Sprint 7 (AI Summaries) — the first module that actually generates AI
 * output. One-directional dependency on every domain module (Contacts,
 * Companies, Deals, Pipelines, Activities) plus AiModule; nothing
 * depends back on this module, so no forwardRef is needed here, same
 * shape as ActivitiesModule's imports.
 *
 * `ThrottlerModule.forRoot` is registered here, not in AppModule — it's
 * scoped to whatever controller in this module's injector tree applies
 * `@UseGuards(ThrottlerGuard)` (see AiSummaryController), so the rest of
 * the app's endpoints are unaffected. 20 requests/minute is generous for
 * a human clicking "regenerate" on a summary card, tight enough to stop
 * a runaway frontend loop from hammering a CPU-bound local model.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot([{ name: 'ai-summary', ttl: 60_000, limit: 20 }]),
    ContactsModule,
    CompaniesModule,
    DealsModule,
    PipelinesModule,
    ActivitiesModule,
    AiModule,
  ],
  controllers: [AiSummaryController],
  providers: [
    ContactSummaryService,
    CompanySummaryService,
    DealSummaryService,
    PipelineSummaryService,
    ActivitySummaryService,
  ],
})
export class AiSummaryModule {}
