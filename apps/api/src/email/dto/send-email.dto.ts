import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class SendEmailDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one recipient is required.' })
  @ArrayMaxSize(50)
  @IsEmail(
    {},
    { each: true, message: 'Every "to" entry must be a valid email address.' },
  )
  to!: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail(
    {},
    { each: true, message: 'Every "cc" entry must be a valid email address.' },
  )
  cc?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail(
    {},
    { each: true, message: 'Every "bcc" entry must be a valid email address.' },
  )
  bcc?: string[];

  @IsString()
  @MinLength(1, { message: 'Subject is required.' })
  @MaxLength(500)
  subject!: string;

  // At least one of bodyText/bodyHtml must be present — enforced below
  // with @ValidateIf rather than making both required, since a
  // plain-text-only or HTML-only send are both legitimate.
  @ValidateIf((dto: SendEmailDto) => !dto.bodyHtml)
  @IsString()
  @MinLength(1, { message: 'Provide bodyText, bodyHtml, or both.' })
  @MaxLength(100000)
  bodyText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200000)
  bodyHtml?: string;

  @IsOptional()
  @IsString()
  @MaxLength(998, {
    message: 'inReplyToMessageId must be a valid RFC822 Message-ID.',
  })
  inReplyToMessageId?: string;
}
