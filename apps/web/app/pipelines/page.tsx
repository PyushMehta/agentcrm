'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Pipeline } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listPipelines,
  updatePipeline,
  deletePipeline,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

/**
 * Pipeline Manager — create, rename (via Pipeline Settings), archive/
 * unarchive, and delete Pipelines. Deliberately a plain list (not a
 * board or table) — this page manages a handful of Pipelines per
 * Organization, not a large dataset, so the Contacts/Companies-style
 * paginated DataTable would be overkill here.
 */
export default function PipelinesPage() {
  const { session } = useAuth();
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      setError(null);
      try {
        const result = await listPipelines(accessToken, {
          limit: 100,
          includeArchived,
        });
        if (!cancelled) setPipelines(result.data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load pipelines.',
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session, includeArchived, reloadToken]);

  async function toggleArchive(pipeline: Pipeline) {
    if (!session) return;
    try {
      await updatePipeline(session.accessToken, pipeline.id, {
        archived: !pipeline.archived,
      });
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to update pipeline.',
      );
    }
  }

  async function handleDelete(pipeline: Pipeline) {
    if (
      !session ||
      !confirm(
        `Delete "${pipeline.name}"? Its deals will keep their history but leave the active board.`,
      )
    )
      return;
    try {
      await deletePipeline(session.accessToken, pipeline.id);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete pipeline.',
      );
    }
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Pipelines</h1>
            <p className="text-sm text-muted-foreground">
              Create and manage the sales processes your Deals move through.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setIncludeArchived((v) => !v)}
            >
              {includeArchived ? 'Hide archived' : 'Show archived'}
            </Button>
            <Link href="/pipelines/new">
              <Button>New pipeline</Button>
            </Link>
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {isLoading ? (
          <div className="flex flex-col gap-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-lg border bg-muted/40"
              />
            ))}
          </div>
        ) : pipelines.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No pipelines yet.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {pipelines.map((pipeline) => (
              <Card key={pipeline.id}>
                <CardContent className="flex items-center justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/pipelines/${pipeline.id}`}
                        className="font-medium hover:underline"
                      >
                        {pipeline.name}
                      </Link>
                      {pipeline.archived && (
                        <Badge variant="outline">Archived</Badge>
                      )}
                      <Badge variant="secondary">
                        {pipeline.stages.length} stages
                      </Badge>
                    </div>
                    {pipeline.description && (
                      <p className="mt-0.5 truncate text-sm text-muted-foreground">
                        {pipeline.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Link href={`/deals?pipelineId=${pipeline.id}`}>
                      <Button variant="outline" size="sm">
                        View board
                      </Button>
                    </Link>
                    <Link href={`/pipelines/${pipeline.id}`}>
                      <Button variant="outline" size="sm">
                        Settings
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void toggleArchive(pipeline)}
                    >
                      {pipeline.archived ? 'Unarchive' : 'Archive'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleDelete(pipeline)}
                    >
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
