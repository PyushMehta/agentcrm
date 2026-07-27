import { Module } from '@nestjs/common';
import { ContactsModule } from '../contacts/contacts.module';
import { CompaniesModule } from '../companies/companies.module';
import { DealsModule } from '../deals/deals.module';
import { ActivitiesModule } from '../activities/activities.module';
import { EmailModule } from '../email/email.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AiModule } from '../ai/ai.module';
import { DuplicateDetectionController } from './duplicate-detection.controller';
import { DuplicateDetectionService } from './duplicate-detection.service';
import { MergeService } from './merge.service';
import { MergeHistoryRepository } from './repositories/merge-history.repository';

/**
 * One-directional dependency on seven other modules (their Services
 * only — see `MergeService`'s constructor), same shape as every other
 * cross-module import in this codebase. Nothing depends back on this
 * module, so no `forwardRef` is needed anywhere here — even though
 * `MergeService` reaches into Contacts/Companies/Deals/Activities/
 * Email/Notifications, all seven of those already either export their
 * Service for exactly this kind of one-directional use (Contacts/
 * Companies/Deals/Activities/Organizations since earlier sprints) or
 * gained that export this sprint specifically for this module (Email,
 * Notifications — see their own module class comments).
 */
@Module({
  imports: [
    ContactsModule,
    CompaniesModule,
    DealsModule,
    ActivitiesModule,
    EmailModule,
    NotificationsModule,
    OrganizationsModule,
    AiModule,
  ],
  controllers: [DuplicateDetectionController],
  providers: [DuplicateDetectionService, MergeService, MergeHistoryRepository],
})
export class DuplicateDetectionModule {}
