import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class AgentDecideDto {
  // Omit to start a new Conversation — same contract as Sprint 11's
  // SendMessageDto, since a no-tool decision delegates straight to
  // ChatService.sendMessage.
  @IsOptional()
  @IsUUID('4', { message: 'conversationId must be a valid UUID.' })
  conversationId?: string;

  @IsString()
  @MinLength(1, { message: 'Message is required.' })
  @MaxLength(4000)
  message!: string;
}
