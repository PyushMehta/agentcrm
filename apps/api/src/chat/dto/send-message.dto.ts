import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SendMessageDto {
  // Omit to start a new Conversation — see ChatService.sendMessage.
  @IsOptional()
  @IsUUID('4', { message: 'conversationId must be a valid UUID.' })
  conversationId?: string;

  @IsString()
  @MinLength(1, { message: 'Message is required.' })
  @MaxLength(4000)
  message!: string;
}
