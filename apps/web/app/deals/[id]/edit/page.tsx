'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CreateDealInput, Deal } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { getDeal, updateDeal, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { DealForm, type DealFormValues } from '@/components/deals/deal-form';

function toFormValues(deal: Deal): Partial<DealFormValues> {
  return {
    pipelineId: deal.pipelineId,
    stageId: deal.stageId,
    companyId: deal.companyId ?? '',
    primaryContactId: deal.primaryContactId ?? '',
    ownerId: deal.ownerId,
    name: deal.name,
    description: deal.description ?? '',
    value: deal.value ?? '',
    currency: deal.currency ?? '',
    probability: deal.probability !== null ? String(deal.probability) : '',
    expectedCloseDate: deal.expectedCloseDate
      ? deal.expectedCloseDate.slice(0, 10)
      : '',
    priority: deal.priority,
    tags: deal.tags.join(', '),
    customFields: deal.customFields ?? {},
  };
}

export default function EditDealPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [deal, setDeal] = useState<Deal | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    getDeal(session.accessToken, id)
      .then(setDeal)
      .catch((err) =>
        setError(
          err instanceof ApiError ? err.message : 'Failed to load deal.',
        ),
      );
  }, [session, id]);

  async function handleSubmit(input: CreateDealInput) {
    if (!session) return;
    await updateDeal(session.accessToken, id, input);
    router.push(`/deals/${id}`);
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">Edit deal</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {deal && session && (
          <DealForm
            accessToken={session.accessToken}
            mode="edit"
            initialValues={toFormValues(deal)}
            onSubmit={handleSubmit}
            submitLabel="Save changes"
          />
        )}
      </div>
    </AppShell>
  );
}
