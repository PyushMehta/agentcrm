import { PartialType } from '@nestjs/mapped-types';
import { CreateActivityDto } from './create-activity.dto';

// Every field optional, same validation rules as CreateActivityDto when a
// field IS provided — PATCH semantics, same pattern as Sprint 2/3's
// UpdateContactDto/UpdateCompanyDto.
export class UpdateActivityDto extends PartialType(CreateActivityDto) {}
