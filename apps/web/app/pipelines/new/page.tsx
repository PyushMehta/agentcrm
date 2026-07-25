'use client';

import { useRouter } from 'next/navigation';
import type { CreatePipelineInput } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { createPipeline } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { PipelineForm } from '@/components/pipelines/pipeline-form';

export default function NewPipelinePage() {
  const { session } = useAuth();
  const router = useRouter();

  async function handleSubmit(input: CreatePipelineInput) {
    if (!session) return;
    const pipeline = await createPipeline(session.accessToken, input);
    router.push(`/pipelines/${pipeline.id}`);
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">New pipeline</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Comes pre-loaded with a standard set of stages (Lead → Qualified →
          Demo Scheduled → Proposal Sent → Negotiation → Won/Lost) — rename,
          reorder, add, or remove them anytime from the pipeline&apos;s
          settings.
        </p>
        <PipelineForm onSubmit={handleSubmit} submitLabel="Create pipeline" />
      </div>
    </AppShell>
  );
}
