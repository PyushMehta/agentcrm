import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ConnectEmailAccountDto {
  @IsEmail({}, { message: 'emailAddress must be a valid email address.' })
  @MaxLength(255)
  emailAddress!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  displayName?: string;

  @IsString()
  @MinLength(1, { message: 'smtpHost is required.' })
  @MaxLength(255)
  smtpHost!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  smtpPort!: number;

  @IsOptional()
  @IsBoolean()
  smtpSecure?: boolean;

  @IsString()
  @MinLength(1, { message: 'smtpUsername is required.' })
  @MaxLength(255)
  smtpUsername!: string;

  @IsString()
  @MinLength(1, { message: 'smtpPassword is required.' })
  @MaxLength(500)
  smtpPassword!: string;

  @IsString()
  @MinLength(1, { message: 'imapHost is required.' })
  @MaxLength(255)
  imapHost!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  imapPort!: number;

  @IsOptional()
  @IsBoolean()
  imapSecure?: boolean;

  @IsString()
  @MinLength(1, { message: 'imapUsername is required.' })
  @MaxLength(255)
  imapUsername!: string;

  @IsString()
  @MinLength(1, { message: 'imapPassword is required.' })
  @MaxLength(500)
  imapPassword!: string;
}
