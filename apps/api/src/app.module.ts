import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { validateEnv } from './config/env.validation';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { AuthModule } from './auth/auth.module';
import { ContactsModule } from './contacts/contacts.module';
import { CompaniesModule } from './companies/companies.module';
import { PipelinesModule } from './pipelines/pipelines.module';
import { DealsModule } from './deals/deals.module';
import { ActivitiesModule } from './activities/activities.module';
import { AiModule } from './ai/ai.module';
import { AiSummaryModule } from './ai-summary/ai-summary.module';
import { AiSalesModule } from './ai-sales/ai-sales.module';
import { RagModule } from './rag/rag.module';
import { WorkflowsModule } from './workflows/workflows.module';
import { ChatModule } from './chat/chat.module';
import { AgentModule } from './agent/agent.module';
import { EmailModule } from './email/email.module';
import { NotificationsModule } from './notifications/notifications.module';
import { LeadsModule } from './leads/leads.module';
import { ImportExportModule } from './import-export/import-export.module';
import { CustomFieldsModule } from './custom-fields/custom-fields.module';
import { DuplicateDetectionModule } from './duplicate-detection/duplicate-detection.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    // Global (default: `global: true`) — makes `EventEmitter2` injectable
    // anywhere in the app, and `@OnEvent` listeners discoverable anywhere,
    // without every module needing to import this one explicitly. This is
    // what lets DealsService/ContactsService/CompaniesService emit
    // workflow-trigger events and WorkflowsService listen for them without
    // either module importing the other — see WorkflowsModule's class
    // comment and README.md "Automation Workflows §Why EventEmitter2, not
    // a direct service call."
    EventEmitterModule.forRoot(),
    PrismaModule,
    UsersModule,
    OrganizationsModule,
    AuthModule,
    ContactsModule,
    CompaniesModule,
    PipelinesModule,
    DealsModule,
    ActivitiesModule,
    AiModule,
    AiSummaryModule,
    AiSalesModule,
    RagModule,
    WorkflowsModule,
    ChatModule,
    AgentModule,
    EmailModule,
    NotificationsModule,
    LeadsModule,
    ImportExportModule,
    CustomFieldsModule,
    DuplicateDetectionModule,
    HealthModule,
  ],
})
export class AppModule {}
