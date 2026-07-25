import { forwardRef, Module } from '@nestjs/common';
import { ContactsController } from './contacts.controller';
import { ContactsService } from './contacts.service';
import { ContactsRepository } from './contacts.repository';
import { TagsRepository } from './repositories/tags.repository';
import { CompaniesModule } from '../companies/companies.module';

@Module({
  // forwardRef: CompaniesModule imports ContactsModule right back (a
  // Company needs to list its Contacts) — see the "why" note on
  // ContactsService/CompaniesService.
  imports: [forwardRef(() => CompaniesModule)],
  controllers: [ContactsController],
  providers: [ContactsService, ContactsRepository, TagsRepository],
  // Exported so CompaniesModule can inject ContactsService — only the
  // Service, never ContactsRepository, preserving "one Repository per
  // table" across the module boundary.
  exports: [ContactsService],
})
export class ContactsModule {}
