import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreatePipelineDto {
  @IsString()
  @MinLength(1, { message: 'Name is required.' })
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}
