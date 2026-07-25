'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import type { CreateActivityInput } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { createActivity } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { ActivityForm } from '@/components/activities/activity-form';

// useSearchParams() requires a Suspense boundary — see Sprint 2's
// app/contacts/new/page.tsx for the "why" (Next.js App Router static
// rendering requirement).
export default function NewActivityPage() {
  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">Log activity</h1>
        <Suspense fallback={null}>
          <NewActivityForm />
        </Suspense>
      </div>
    </AppShell>
  );
}

function NewActivityForm() {
  const { session } = useAuth();
  const router = useRouter();
  // Populated when arriving via a "Log activity" quick action on a
  // Contact's, Company's, or (Sprint 5) Deal's details page.
  const searchParams = useSearchParams();
  const contactId = searchParams.get('contactId') ?? undefined;
  const companyId = searchParams.get('companyId') ?? undefined;
  const dealId = searchParams.get('dealId') ?? undefined;

  async function handleSubmit(input: CreateActivityInput) {
    if (!session) return;
    const activity = await createActivity(session.accessToken, input);
    router.push(`/activities/${activity.id}`);
  }

  if (!session) return null;

  // Only set keys that are actually present — an explicit `undefined`
  // value would override ActivityForm's own EMPTY_VALUES defaults (''),
  // and every field downstream assumes a string, not undefined.
  const initialValues: {
    contactId?: string;
    companyId?: string;
    dealId?: string;
  } = {};
  if (contactId) initialValues.contactId = contactId;
  if (companyId) initialValues.companyId = companyId;
  if (dealId) initialValues.dealId = dealId;

  return (
    <ActivityForm
      accessToken={session.accessToken}
      initialValues={initialValues}
      onSubmit={handleSubmit}
      submitLabel="Log activity"
    />
  );
}
