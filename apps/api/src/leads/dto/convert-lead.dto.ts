import { IsOptional, IsUUID } from 'class-validator';

export class ConvertLeadDto {
  // Existence AND organization ownership are both verified in
  // LeadsService (via DealsService.assertBelongsToOrganization) before
  // this is ever used — this decorator only checks that it's shaped
  // like a UUID, same posture as CreateContactDto.companyId.
  @IsOptional()
  @IsUUID('4', { message: 'dealId must be a valid UUID.' })
  dealId?: string;
}
