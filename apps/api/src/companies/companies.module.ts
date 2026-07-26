import { forwardRef, Module } from '@nestjs/common';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { CompaniesRepository } from './companies.repository';
import { CompanyTagsRepository } from './repositories/company-tags.repository';
import { ContactsModule } from '../contacts/contacts.module';
import { CustomFieldsModule } from '../custom-fields/custom-fields.module';

@Module({
  // forwardRef: ContactsModule imports CompaniesModule right back (a
  // Contact needs to verify its companyId belongs to the caller's
  // Organization) — see the "why" note on CompaniesService/ContactsService.
  imports: [forwardRef(() => ContactsModule), CustomFieldsModule],
  controllers: [CompaniesController],
  providers: [CompaniesService, CompaniesRepository, CompanyTagsRepository],
  // Exported so ContactsModule can inject CompaniesService — only the
  // Service, never CompaniesRepository, preserving "one Repository per
  // table" across the module boundary.
  exports: [CompaniesService],
})
export class CompaniesModule {}
