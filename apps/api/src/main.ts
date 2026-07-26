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
  //
  // `exposedHeaders: ['Content-Disposition']` — Sprint 16 (Import/
  // Export): a browser hides every response header from JS on a
  // cross-origin fetch except a small CORS-safelisted set, and
  // `Content-Disposition` isn't in it by default. Without this,
  // `apps/web/lib/api-client.ts`'s `downloadExport()` can still read
  // the exported file's *body* (never blocked) but silently can't read
  // the real filename `ExportService` set, falling back to a generic
  // one — caught via a real Playwright download, not by inspection.
  app.enableCors({
    origin: config.get('WEB_ORIGIN', { infer: true }),
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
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
