import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Opts a route OUT of the globally-applied JwtAuthGuard. Every route is
 * protected by default (fail closed) — this is the one explicit,
 * visible way to make an exception. See docs/AUTHENTICATION.md §12.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
