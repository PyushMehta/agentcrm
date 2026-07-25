'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import * as api from './api-client';
import type { AuthSession } from './api-client';

interface AuthContextValue {
  session: AuthSession | null;
  /** True only while the initial silent-refresh (on page load) is in
   * flight — pages use this to avoid redirecting to /login before we've
   * even checked whether a session can be restored from the refresh
   * cookie. */
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    organizationName: string;
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Holds the access token in React state only — never localStorage — per
 * docs/AUTHENTICATION.md §18. That means a full page reload loses it, so
 * on mount this silently calls POST /auth/refresh, which succeeds off the
 * httpOnly refresh cookie alone (no access token needed) and restores the
 * session transparently. This is the standard pattern for memory-held
 * access tokens, not a workaround.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    api
      .refreshSession()
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api.login({ email, password });
    setSession(result);
  }, []);

  const register = useCallback(
    async (input: {
      organizationName: string;
      name: string;
      email: string;
      password: string;
    }) => {
      const result = await api.registerAccount(input);
      setSession(result);
    },
    [],
  );

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ session, isLoading, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
