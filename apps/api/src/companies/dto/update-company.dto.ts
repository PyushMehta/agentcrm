import { PartialType } from '@nestjs/mapped-types';
import { CreateCompanyDto } from './create-company.dto';

// Every field optional, same validation rules as CreateCompanyDto when a
// field IS provided — PATCH semantics, identical pattern to Sprint 2's
// UpdateContactDto.
export class UpdateCompanyDto extends PartialType(CreateCompanyDto) {}
