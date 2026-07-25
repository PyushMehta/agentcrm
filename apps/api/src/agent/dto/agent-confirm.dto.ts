import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

/**
 * The frontend echoes back exactly the `tool`/`arguments` it displayed
 * on the confirmation card — see packages/types/src/agent.ts's
 * `AgentConfirmInput` doc comment for why that echo is never trusted at
 * face value: `AgentService.confirm` re-validates both against the real
 * Tool Registry and the caller's real permissions before executing
 * anything, exactly as if this were the first time either had been
 * seen.
 */
export class AgentConfirmDto {
  @IsUUID('4', { message: 'conversationId must be a valid UUID.' })
  conversationId!: string;

  @IsString()
  @MinLength(1, { message: 'tool is required.' })
  tool!: string;

  @IsOptional()
  @IsObject()
  arguments?: Record<string, unknown>;
}
