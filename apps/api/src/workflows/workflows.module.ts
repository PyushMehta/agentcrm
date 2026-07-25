import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ActivitiesModule } from '../activities/activities.module';
import { AiModule } from '../ai/ai.module';
import { WorkflowsController } from './workflows.controller';
import { WorkflowsService } from './workflows.service';
import { WorkflowActionExecutorService } from './workflow-action-executor.service';
import { WorkflowsRepository } from './repositories/workflows.repository';

/**
 * Sprint 10 (Automation Workflows). Imports `ActivitiesModule` (the
 * `CREATE_ACTIVITY` action, and to pull "recent activity" context for
 * the two AI actions) and `AiModule` (the two `GENERATE_AI_*` actions,
 * calling `AiService` exactly as `AiSalesModule` already does) — both
 * one-directional, neither module depends back on `WorkflowsModule`, so
 * no `forwardRef` is needed here.
 *
 * Deliberately does NOT import `DealsModule`/`ContactsModule`/
 * `CompaniesModule`: `WorkflowsService.handleEvent` is wired up as an
 * `@OnEvent` listener (via the globally-registered `EventEmitterModule`
 * in `app.module.ts`), not a method those modules' Services call
 * directly — see README.md "Automation Workflows §Why EventEmitter2, not
 * a direct service call." That choice is what keeps this module's
 * dependency graph a dead end (nothing needs to import
 * `WorkflowsModule`), avoiding a module cycle back through
 * `ActivitiesModule → DealsModule`.
 *
 * Its own `ThrottlerModule.forRoot` (distinct name from `ai-summary`'s/
 * `ai-sales`'s/`rag`'s) — `POST /workflows/:id/test` can trigger a real AI
 * call (`GENERATE_AI_EMAIL`/`GENERATE_AI_NEXT_ACTION`) exactly like
 * `AiSummaryController`/`AiSalesController`/`DocumentsController` do, so
 * it needs the same "protect the local model from being hammered"
 * limiter as every other AI-triggering endpoint in this app. Automatic,
 * event-triggered execution isn't rate-limited here — it's already
 * bounded by however often the triggering CRUD endpoints themselves are
 * called.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot([{ name: 'workflows', ttl: 60_000, limit: 20 }]),
    ActivitiesModule,
    AiModule,
  ],
  controllers: [WorkflowsController],
  providers: [
    WorkflowsService,
    WorkflowActionExecutorService,
    WorkflowsRepository,
  ],
})
export class WorkflowsModule {}
