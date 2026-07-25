import { CookieOptions } from 'express';
import { NodeEnv } from '../config/env.validation';

export const REFRESH_TOKEN_COOKIE_NAME = 'agentcrm_refresh_token';

/**
 * httpOnly so client-side JavaScript can never read the refresh token —
 * removes it from the XSS attack surface entirely. `secure` is only
 * forced in production because local development over plain
 * `http://localhost` has no TLS to require. See docs/AUTHENTICATION.md
 * §18.
 */
export function buildRefreshCookieOptions(
  nodeEnv: NodeEnv,
  expiresAt: Date,
): CookieOptions {
  return {
    httpOnly: true,
    secure: nodeEnv === 'production',
    sameSite: 'lax',
    path: '/auth',
    expires: expiresAt,
  };
}

export function buildClearCookieOptions(nodeEnv: NodeEnv): CookieOptions {
  return {
    httpOnly: true,
    secure: nodeEnv === 'production',
    sameSite: 'lax',
    path: '/auth',
  };
}
