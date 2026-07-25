'use client';

import { useEffect, useState } from 'react';
import type { AiHealthResponse } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { getAiHealth, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const PROVIDER_LABELS: Record<AiHealthResponse['provider'], string> = {
  openai: 'OpenAI',
  claude: 'Claude',
  gemini: 'Gemini',
  local: 'Local model',
};

/**
 * Settings — currently just the AI Status section (Sprint 6). This is
 * read-only status, not a configuration form: the AI layer is configured
 * via environment variables only (see README.md "AI Architecture"), so
 * there is nothing here to edit yet — a future Developer Mode could add
 * per-Organization overrides on top of this same GET /ai/health data.
 */
export default function SettingsPage() {
  const { session } = useAuth();
  const [health, setHealth] = useState<AiHealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    const accessToken = session.accessToken;
    async function run() {
      try {
        setHealth(await getAiHealth(accessToken));
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Failed to load AI status.',
        );
      }
    }
    void run();
  }, [session]);

  return (
    <AppShell>
      <div className="flex max-w-2xl flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">
            Instance configuration and status.
          </p>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">AI Status</CardTitle>
          </CardHeader>
          <CardContent>
            {!health && !error && (
              <p className="text-sm text-muted-foreground">Loading…</p>
            )}
            {health && (
              <dl className="grid grid-cols-2 gap-y-4 text-sm">
                <dt className="text-muted-foreground">Provider</dt>
                <dd className="font-medium">
                  {PROVIDER_LABELS[health.provider]}
                </dd>

                <dt className="text-muted-foreground">Model</dt>
                <dd className="font-medium">{health.model}</dd>

                <dt className="text-muted-foreground">Streaming</dt>
                <dd>
                  <Badge variant="outline">
                    {health.streamingEnabled ? 'Enabled' : 'Disabled'}
                  </Badge>
                </dd>

                <dt className="text-muted-foreground">Connection status</dt>
                <dd>
                  {health.providerConfigured ? (
                    <Badge
                      variant="outline"
                      className="border-emerald-500/50 text-emerald-700 dark:text-emerald-400"
                    >
                      Configured
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="border-amber-500/50 text-amber-700 dark:text-amber-400"
                    >
                      Not configured
                    </Badge>
                  )}
                </dd>
              </dl>
            )}
            {health && !health.providerConfigured && (
              <p className="mt-4 text-xs text-muted-foreground">
                No API key is set for the {PROVIDER_LABELS[health.provider]}{' '}
                provider — this reflects configuration presence, not a live
                connectivity check. No AI features are wired up yet (Sprint 6
                ships the architecture only); this simply reports what a future
                feature would use.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
