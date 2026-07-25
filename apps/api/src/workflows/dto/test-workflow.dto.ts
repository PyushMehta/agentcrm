import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/**
 * Every field optional and none re-validated for organization ownership
 * (see WorkflowsController's class comment) — a manual test is a
 * deliberate, authenticated dry run against either a real entity id (so
 * `CREATE_ACTIVITY` attaches to a real record and `GENERATE_AI_*` gets
 * real recent-activity context) or purely hypothetical field values. An
 * entirely empty body is valid: `CREATE_ACTIVITY` creates an unattached
 * Activity, AI actions report themselves skipped.
 */
export class TestWorkflowDto {
  @IsOptional()
  @IsUUID('4', { message: 'dealId must be a valid UUID.' })
  dealId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  dealName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  pipelineName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  stageName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  priority?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  status?: string;

  @IsOptional()
  @IsUUID('4', { message: 'companyId must be a valid UUID.' })
  companyId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  companyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  companyIndustry?: string;

  @IsOptional()
  @IsUUID('4', { message: 'contactId must be a valid UUID.' })
  contactId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  contactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contactStatus?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contactSource?: string;
}
