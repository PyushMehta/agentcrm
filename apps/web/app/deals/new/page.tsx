'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import type { CreateDealInput } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { createDeal } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { DealForm } from '@/components/deals/deal-form';

// useSearchParams() requires a Suspense boundary — see Sprint 2's
// app/contacts/new/page.tsx for the "why."
export default function NewDealPage() {
  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">New deal</h1>
        <Suspense fallback={null}>
          <NewDealForm />
        </Suspense>
      </div>
    </AppShell>
  );
}

function NewDealForm() {
  const { session } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  // Populated by the Kanban column's "+" quick action
  // (?pipelineId=&stageId=) or a future Company/Contact quick action
  // (?companyId=/?primaryContactId=), matching the established
  // deep-link pre-fill pattern from Sprint 3's "Add contact" and Sprint
  // 4's "Log activity."
  const pipelineId = searchParams.get('pipelineId') ?? undefined;
  const stageId = searchParams.get('stageId') ?? undefined;
  const companyId = searchParams.get('companyId') ?? undefined;
  const primaryContactId = searchParams.get('primaryContactId') ?? undefined;

  async function handleSubmit(input: CreateDealInput) {
    if (!session) return;
    const deal = await createDeal(session.accessToken, input);
    router.push(`/deals/${deal.id}`);
  }

  if (!session) return null;

  const initialValues: Record<string, string> = {};
  if (pipelineId) initialValues.pipelineId = pipelineId;
  if (stageId) initialValues.stageId = stageId;
  if (companyId) initialValues.companyId = companyId;
  if (primaryContactId) initialValues.primaryContactId = primaryContactId;

  return (
    <DealForm
      accessToken={session.accessToken}
      mode="create"
      initialValues={initialValues}
      onSubmit={handleSubmit}
      submitLabel="Create deal"
    />
  );
}
