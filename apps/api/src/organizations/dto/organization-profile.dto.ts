import { Organization } from '@prisma/client';

export class OrganizationProfileDto {
  id!: string;
  name!: string;
  slug!: string;

  static fromEntity(organization: Organization): OrganizationProfileDto {
    const dto = new OrganizationProfileDto();
    dto.id = organization.id;
    dto.name = organization.name;
    dto.slug = organization.slug;
    return dto;
  }
}
