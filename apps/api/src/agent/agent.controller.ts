import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AgentResponse, AgentToolDefinition } from '@agentcrm/types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { AgentService } from './agent.service';
import { AgentDecideDto } from './dto/agent-decide.dto';
import { AgentConfirmDto } from './dto/agent-confirm.dto';

/**
 * Thin — every route is one line into `AgentService`. Same enforcement
 * posture as every prior sprint's Controller: `organizationId` is
 * always resolved from `@CurrentUser()`, never the client; the full
 * `AuthenticatedUser` (not just the id) is passed through to
 * `AgentService` since `ToolValidationService` needs the caller's
 * resolved `permissions` array, not just their identity.
 *
 * `ThrottlerGuard` (via this module's own `ThrottlerModule.forRoot`)
 * guards the whole controller — `decide` and `confirm` both trigger real
 * AI calls, same "protect the local model from being hammered" posture
 * as every other AI-triggering controller in this app.
 */
@UseGuards(ThrottlerGuard)
@Controller('agent')
export class AgentController {
  constructor(private readonly agentService: AgentService) {}

  @Post('decide')
  decide(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AgentDecideDto,
  ): Promise<AgentResponse> {
    return this.agentService.decide(user.organizationId, user, dto);
  }

  @Post('confirm')
  confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AgentConfirmDto,
  ): Promise<AgentResponse> {
    return this.agentService.confirm(user.organizationId, user, dto);
  }

  @Get('tools')
  listTools(): AgentToolDefinition[] {
    return this.agentService.listTools();
  }
}
