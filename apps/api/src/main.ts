import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import type { EnvironmentVariables } from './config/env.validation';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const config = app.get(ConfigService<EnvironmentVariables, true>);

  // `credentials: true` is required for the browser to send/receive the
  // httpOnly refresh-token cookie cross-origin (frontend on :3000, API on
  // :4000 in dev) — see docs/AUTHENTICATION.md §18.
  app.enableCors({
    origin: config.get('WEB_ORIGIN', { infer: true }),
    credentials: true,
  });

  app.use(cookieParser());

  // Global validation: every DTO is validated, unknown properties are
  // rejected outright, and payloads are transformed into typed class
  // instances before reaching a controller — "no raw request bodies
  // inside services" is enforced here, once, for the whole app.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
}

void bootstrap();
