import { Module } from '@nestjs/common';
import { ContactsModule } from '../contacts/contacts.module';
import { CompaniesModule } from '../companies/companies.module';
import { DealsModule } from '../deals/deals.module';
import { CustomFieldsModule } from '../custom-fields/custom-fields.module';
import { ImportExportController } from './import-export.controller';
import { ImportService } from './import.service';
import { ExportService } from './export.service';
import { ContactImportValidator } from './validators/contact-import.validator';
import { CompanyImportValidator } from './validators/company-import.validator';
import { DealImportValidator } from './validators/deal-import.validator';
import { DataImportRepository } from './repositories/data-import.repository';
import { FieldMappingRepository } from './repositories/field-mapping.repository';

/**
 * One-directional dependency on ContactsModule/CompaniesModule/
 * DealsModule (their Services only — see `*ImportValidator`s and
 * `ImportService`/`ExportService`), same shape as `AiSummaryModule`'s
 * imports. Nothing depends back on this module. `PrismaModule` is
 * global (see PrismaModule's own `@Global()`), so `PrismaService` is
 * injectable here without an explicit import. `CustomFieldsModule`
 * (Sprint 17 integration) is the same one-directional shape — this
 * module uses its exported `CustomFieldValidator` for both `ImportService`
 * (validate custom field cells before reporting a row "valid") and
 * `ExportService` (one dynamic CSV column per definition).
 */
@Module({
  imports: [ContactsModule, CompaniesModule, DealsModule, CustomFieldsModule],
  controllers: [ImportExportController],
  providers: [
    ImportService,
    ExportService,
    ContactImportValidator,
    CompanyImportValidator,
    DealImportValidator,
    DataImportRepository,
    FieldMappingRepository,
  ],
})
export class ImportExportModule {}
