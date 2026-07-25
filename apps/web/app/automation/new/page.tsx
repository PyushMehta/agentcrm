'use client';

import { useRouter } from 'next/navigation';
import type { CreateWorkflowInput } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { createWorkflow } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { WorkflowForm } from '@/components/automation/workflow-form';

export default function NewWorkflowPage() {
  const { session } = useAuth();
  const router = useRouter();

  async function handleSubmit(input: CreateWorkflowInput) {
    if (!session) return;
    await createWorkflow(session.accessToken, input);
    router.push('/automation');
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">New workflow</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Runs synchronously the moment its event happens — no delay, no
          background job. A workflow that generates an AI email or next-action
          suggestion adds real time to that request.
        </p>
        <WorkflowForm onSubmit={handleSubmit} submitLabel="Create workflow" />
      </div>
    </AppShell>
  );
}
