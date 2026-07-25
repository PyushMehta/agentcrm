import { PartialType } from '@nestjs/mapped-types';
import { CreateContactDto } from './create-contact.dto';

// Every field optional, same validation rules as CreateContactDto when a
// field IS provided — PATCH semantics: only supplied fields are changed.
export class UpdateContactDto extends PartialType(CreateContactDto) {}
