import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ContactsModule } from '../contacts/contacts.module';
import { CompaniesModule } from '../companies/companies.module';
import { DealsModule } from '../deals/deals.module';
import { ActivitiesModule } from '../activities/activities.module';
import { PipelinesModule } from '../pipelines/pipelines.module';
import { ChatModule } from '../chat/chat.module';
import { AiModule } from '../ai/ai.module';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { ToolDispatcherService } from './tool-dispatcher.service';
import { ToolValidationService } from './tool-validation.service';
import { ToolExecutorService } from './tool-executor.service';

/**
 * Sprint 12 (AI Agent / Tool Calling). Imports every business module a
 * registered tool might need to call (`ToolExecutorService`'s dispatch
 * table — see that class), `ChatModule` (to delegate a no-tool decision
 * to the exact same RAG-chat pipeline Sprint 11 built, and to reuse
 * Conversation persistence), and `AiModule` (for `AiService` and the
 * already-exported `ToolRegistryService` from Sprint 6). All
 * one-directional — nothing imports `AgentModule` back, so no
 * `forwardRef` is needed, same shape as `WorkflowsModule`'s and
 * `ChatModule`'s own dependency graphs.
 *
 * Its own `ThrottlerModule.forRoot` (distinct name from every other
 * AI-triggering module's) scopes rate limiting to `AgentController`
 * only.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot([{ name: 'agent', ttl: 60_000, limit: 20 }]),
    ContactsModule,
    CompaniesModule,
    DealsModule,
    ActivitiesModule,
    PipelinesModule,
    ChatModule,
    AiModule,
  ],
  controllers: [AgentController],
  providers: [
    AgentService,
    ToolDispatcherService,
    ToolValidationService,
    ToolExecutorService,
  ],
})
export class AgentModule {}
