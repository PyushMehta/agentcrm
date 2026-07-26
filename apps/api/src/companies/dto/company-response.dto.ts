import type { Company as CompanyShape } from '@agentcrm/types';
import {
  Company,
  CompanyTag,
  CompanyTagAssignment,
  User,
} from '@prisma/client';

export type CompanyWithRelations = Company & {
  createdBy: User;
  tags: (CompanyTagAssignment & { tag: CompanyTag })[];
  _count: { contacts: number };
};

/**
 * Shapes a Company for the wire, matching the `Company` interface shared
 * with the frontend via @agentcrm/types — same pattern as Sprint 2's
 * ContactResponseDto. `annualRevenue` is converted from Prisma's `bigint`
 * to a decimal string here (JSON has no BigInt type — see
 * packages/types/src/companies.ts for why a string, not a number).
 */
export class CompanyResponseDto implements CompanyShape {
  id!: string;
  name!: string;
  legalName!: string | null;
  website!: string | null;
  domain!: string | null;
  email!: string | null;
  phone!: string | null;
  industry!: CompanyShape['industry'];
  employeeCount!: number | null;
  annualRevenue!: string | null;
  description!: string | null;
  linkedin!: string | null;
  twitter!: string | null;
  addressLine1!: string | null;
  addressLine2!: string | null;
  city!: string | null;
  state!: string | null;
  country!: string | null;
  postalCode!: string | null;
  timezone!: string | null;
  notes!: string | null;
  tags!: string[];
  contactCount!: number;
  createdBy!: { id: string; name: string };
  customFields!: Record<string, unknown> | null;
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(company: CompanyWithRelations): CompanyResponseDto {
    const dto = new CompanyResponseDto();
    dto.id = company.id;
    dto.name = company.name;
    dto.legalName = company.legalName;
    dto.website = company.website;
    dto.domain = company.domain;
    dto.email = company.email;
    dto.phone = company.phone;
    dto.industry = company.industry;
    dto.employeeCount = company.employeeCount;
    dto.annualRevenue =
      company.annualRevenue === null ? null : company.annualRevenue.toString();
    dto.description = company.description;
    dto.linkedin = company.linkedin;
    dto.twitter = company.twitter;
    dto.addressLine1 = company.addressLine1;
    dto.addressLine2 = company.addressLine2;
    dto.city = company.city;
    dto.state = company.state;
    dto.country = company.country;
    dto.postalCode = company.postalCode;
    dto.timezone = company.timezone;
    dto.notes = company.notes;
    dto.tags = company.tags.map((assignment) => assignment.tag.name);
    dto.contactCount = company._count.contacts;
    dto.createdBy = { id: company.createdBy.id, name: company.createdBy.name };
    dto.customFields =
      (company.customFields as Record<string, unknown> | null) ?? null;
    dto.createdAt = company.createdAt.toISOString();
    dto.updatedAt = company.updatedAt.toISOString();
    return dto;
  }
}
