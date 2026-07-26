import { Module } from '@nestjs/common';
import { CustomFieldsController } from './custom-fields.controller';
import { CustomFieldsService } from './custom-fields.service';
import { CustomFieldsRepository } from './repositories/custom-fields.repository';
import { CustomFieldValidator } from './validators/custom-field.validator';

/**
 * No `imports` — unlike Sprint 16's `ImportExportModule`, this module
 * doesn't depend on Contacts/Companies/Deals; it's the other direction
 * (THEY depend on IT, via `CustomFieldValidator`). `PrismaModule` is
 * global, so `PrismaService` is injectable in `CustomFieldsRepository`
 * without an explicit import here.
 *
 * Exports only `CustomFieldValidator`, never `CustomFieldsService` or
 * `CustomFieldsRepository` — every other module that needs custom-field
 * behavior only ever needs to VALIDATE a value object against live
 * definitions (Contacts/Companies/Deals on create/update, Import/Export
 * for Sprint 16 integration); none of them manage field DEFINITIONS
 * themselves, so the definition-CRUD surface (`CustomFieldsService`)
 * stays private to this module and its own Controller — same "one
 * exported surface per module boundary" rule as every other module in
 * this codebase (see ContactsModule's class comment).
 */
@Module({
  controllers: [CustomFieldsController],
  providers: [
    CustomFieldsService,
    CustomFieldsRepository,
    CustomFieldValidator,
  ],
  exports: [CustomFieldValidator],
})
export class CustomFieldsModule {}
