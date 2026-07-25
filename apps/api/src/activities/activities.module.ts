import { Module } from '@nestjs/common';
import { ActivitiesController } from './activities.controller';
import { TimelineController } from './timeline.controller';
import { ActivitiesService } from './activities.service';
import { ActivitiesRepository } from './activities.repository';
import { ContactsModule } from '../contacts/contacts.module';
import { CompaniesModule } from '../companies/companies.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { DealsModule } from '../deals/deals.module';

@Module({
  // One-directional imports — no forwardRef needed. ActivitiesService
  // reads from ContactsService/CompaniesService/DealsService (to
  // validate contactId/companyId/dealId ownership) and
  // MembershipsService (to validate mentioned user IDs), but nothing in
  // ContactsModule, CompaniesModule, DealsModule, or OrganizationsModule
  // depends back on ActivitiesModule. See ActivitiesService's
  // class-level comment.
  imports: [ContactsModule, CompaniesModule, DealsModule, OrganizationsModule],
  controllers: [ActivitiesController, TimelineController],
  providers: [ActivitiesService, ActivitiesRepository],
  exports: [ActivitiesService],
})
export class ActivitiesModule {}
