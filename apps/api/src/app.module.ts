import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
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
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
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
    HealthModule,
  ],
})
export class AppModule {}
