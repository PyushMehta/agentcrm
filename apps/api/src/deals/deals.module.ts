import { forwardRef, Module } from '@nestjs/common';
import { DealsController } from './deals.controller';
import { DealsService } from './deals.service';
import { DealsRepository } from './deals.repository';
import { DealTagsRepository } from './repositories/deal-tags.repository';
import { ContactsModule } from '../contacts/contacts.module';
import { CompaniesModule } from '../companies/companies.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { PipelinesModule } from '../pipelines/pipelines.module';
import { CustomFieldsModule } from '../custom-fields/custom-fields.module';

@Module({
  imports: [
    ContactsModule,
    CompaniesModule,
    OrganizationsModule,
    // forwardRef: see PipelinesModule's matching note — this is the
    // other half of the Deals↔Pipelines cycle.
    forwardRef(() => PipelinesModule),
    CustomFieldsModule,
  ],
  controllers: [DealsController],
  providers: [DealsService, DealsRepository, DealTagsRepository],
  // Exported so PipelinesModule can inject DealsService (for the Kanban
  // board) and so ActivitiesModule can inject it (to validate `dealId`
  // — see ActivitiesModule).
  exports: [DealsService],
})
export class DealsModule {}
