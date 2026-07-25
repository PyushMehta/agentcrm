'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CreateWorkflowInput, Workflow } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { getWorkflow, updateWorkflow, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import {
  WorkflowForm,
  type WorkflowFormValues,
} from '@/components/automation/workflow-form';

function toFormValues(workflow: Workflow): Partial<WorkflowFormValues> {
  return {
    name: workflow.name,
    description: workflow.description ?? '',
    event: workflow.event,
    enabled: workflow.enabled,
    useCondition: workflow.condition !== null,
    conditionField: workflow.condition?.field ?? 'stageName',
    conditionValue: workflow.condition?.value ?? '',
    actions: workflow.actions.map((action) => ({
      type: action.type,
      title: action.config?.title ?? '',
      content: action.config?.content ?? '',
      activityType: action.config?.activityType ?? 'NOTE',
    })),
  };
}

export default function EditWorkflowPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    getWorkflow(session.accessToken, id)
      .then((result) => {
        if (!cancelled) setWorkflow(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load workflow.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session, id]);

  async function handleSubmit(input: CreateWorkflowInput) {
    if (!session) return;
    await updateWorkflow(session.accessToken, id, input);
    router.push('/automation');
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">Edit workflow</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {workflow && (
          <WorkflowForm
            initialValues={toFormValues(workflow)}
            onSubmit={handleSubmit}
            submitLabel="Save changes"
          />
        )}
      </div>
    </AppShell>
  );
}
