import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';

interface HealthResponse {
  status: 'ok';
}

@Controller('health')
export class HealthController {
  // A global JwtAuthGuard now protects every route by default (see
  // AuthModule) — health checks (load balancers, uptime monitors) must
  // stay reachable without credentials, so this is explicitly public.
  @Public()
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
