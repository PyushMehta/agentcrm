'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Workflow, WorkflowExecutionResult } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listWorkflows,
  deleteWorkflow,
  enableWorkflow,
  disableWorkflow,
  testWorkflow,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

const EVENT_LABELS: Record<Workflow['event'], string> = {
  DEAL_CREATED: 'Deal created',
  DEAL_UPDATED: 'Deal updated',
  DEAL_STAGE_CHANGED: 'Deal enters stage',
  COMPANY_CREATED: 'Company created',
  CONTACT_CREATED: 'Contact created',
};

/**
 * Workflow List — create, enable/disable, delete, and run a manual test
 * per Workflow. Plain list (like Pipelines), not a paginated DataTable —
 * an Organization's automation rule count is small by nature (each one is
 * hand-authored), same reasoning as the Pipelines list.
 */
export default function AutomationPage() {
  const { session } = useAuth();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [testResults, setTestResults] = useState<
    Record<string, WorkflowExecutionResult | 'error' | undefined>
  >({});
  const [testingId, setTestingId] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      setError(null);
      try {
        const result = await listWorkflows(accessToken, { limit: 100 });
        if (!cancelled) setWorkflows(result.data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load workflows.',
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
  }, [session, reloadToken]);

  async function toggleEnabled(workflow: Workflow) {
    if (!session) return;
    try {
      if (workflow.enabled) {
        await disableWorkflow(session.accessToken, workflow.id);
      } else {
        await enableWorkflow(session.accessToken, workflow.id);
      }
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to update workflow.',
      );
    }
  }

  async function handleDelete(workflow: Workflow) {
    if (!session || !confirm(`Delete "${workflow.name}"?`)) return;
    try {
      await deleteWorkflow(session.accessToken, workflow.id);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete workflow.',
      );
    }
  }

  async function handleTest(workflow: Workflow) {
    if (!session) return;
    setTestingId(workflow.id);
    setTestResults((prev) => ({ ...prev, [workflow.id]: undefined }));
    try {
      const result = await testWorkflow(session.accessToken, workflow.id, {});
      setTestResults((prev) => ({ ...prev, [workflow.id]: result }));
    } catch {
      setTestResults((prev) => ({ ...prev, [workflow.id]: 'error' }));
    } finally {
      setTestingId(null);
    }
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Automation</h1>
            <p className="text-sm text-muted-foreground">
              Workflows that run automatically when Deals, Companies, or
              Contacts change — synchronously, no queue, no delay.
            </p>
          </div>
          <Link href="/automation/new">
            <Button>New workflow</Button>
          </Link>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {isLoading ? (
          <div className="flex flex-col gap-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-lg border bg-muted/40"
              />
            ))}
          </div>
        ) : workflows.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No workflows yet.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {workflows.map((workflow) => {
              const result = testResults[workflow.id];
              return (
                <Card key={workflow.id}>
                  <CardContent className="flex flex-col gap-2 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/automation/${workflow.id}/edit`}
                            className="font-medium hover:underline"
                          >
                            {workflow.name}
                          </Link>
                          <Badge
                            variant={workflow.enabled ? 'secondary' : 'outline'}
                          >
                            {workflow.enabled ? 'Enabled' : 'Disabled'}
                          </Badge>
                          <Badge variant="outline">
                            {EVENT_LABELS[workflow.event]}
                          </Badge>
                          {workflow.condition && (
                            <Badge variant="outline">
                              {workflow.condition.field} ={' '}
                              {workflow.condition.value}
                            </Badge>
                          )}
                          <Badge variant="outline">
                            {workflow.actions.length} action
                            {workflow.actions.length === 1 ? '' : 's'}
                          </Badge>
                        </div>
                        {workflow.description && (
                          <p className="mt-0.5 truncate text-sm text-muted-foreground">
                            {workflow.description}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={testingId === workflow.id}
                          onClick={() => void handleTest(workflow)}
                        >
                          {testingId === workflow.id ? 'Testing…' : 'Test'}
                        </Button>
                        <Link href={`/automation/${workflow.id}/edit`}>
                          <Button variant="outline" size="sm">
                            Edit
                          </Button>
                        </Link>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void toggleEnabled(workflow)}
                        >
                          {workflow.enabled ? 'Disable' : 'Enable'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleDelete(workflow)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>

                    {result === 'error' && (
                      <p className="text-sm text-destructive">
                        Test failed to run.
                      </p>
                    )}
                    {result && result !== 'error' && (
                      <div className="rounded-md border bg-muted/30 p-2 text-sm">
                        <p className="font-medium">
                          {result.matched
                            ? 'Ran — see each action below.'
                            : "Condition didn't match — no actions ran."}
                        </p>
                        {result.actions.map((action) => (
                          <p
                            key={action.actionId}
                            className="text-muted-foreground"
                          >
                            <Badge
                              variant={
                                action.status === 'success'
                                  ? 'secondary'
                                  : 'outline'
                              }
                              className="mr-1.5"
                            >
                              {action.status}
                            </Badge>
                            {action.type}: {action.message}
                          </p>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
