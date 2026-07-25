import { IsString, MaxLength, MinLength } from 'class-validator';

export class RenameConversationDto {
  @IsString()
  @MinLength(1, { message: 'Title is required.' })
  @MaxLength(200)
  title!: string;
}
