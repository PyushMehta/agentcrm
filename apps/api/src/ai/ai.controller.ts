import { Controller, Get } from '@nestjs/common';
import { AiService } from './ai.service';
import { AiHealthResponseDto } from './dto/ai-health-response.dto';

/**
 * No route-level @Roles()/@RequirePermissions() — same posture as every
 * other module this sprint (see CompaniesController): the global
 * JwtAuthGuard is enough here, since this endpoint returns configuration
 * (provider/model/streaming), not tenant data. Not @Public() either —
 * unlike GET /health, this isn't an uptime-probe endpoint, it's
 * consumed by the authenticated Settings page.
 */
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('health')
  getHealth(): AiHealthResponseDto {
    return this.aiService.getHealth();
  }
}
