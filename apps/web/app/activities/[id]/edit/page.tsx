'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Activity, CreateActivityInput } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { getActivity, updateActivity, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import {
  ActivityForm,
  type ActivityFormValues,
} from '@/components/activities/activity-form';

function toLocalDateTimeInputValue(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toFormValues(activity: Activity): Partial<ActivityFormValues> {
  return {
    contactId: activity.contactId ?? '',
    companyId: activity.companyId ?? '',
    dealId: activity.dealId ?? '',
    title: activity.title,
    content: activity.content ?? '',
    type: activity.type,
    status: activity.status,
    visibility: activity.visibility,
    pinned: activity.pinned,
    occurredAt: toLocalDateTimeInputValue(activity.occurredAt),
    mentionUserIds: activity.mentions.map((m) => m.id),
  };
}

export default function EditActivityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    getActivity(session.accessToken, id)
      .then(setActivity)
      .catch((err) =>
        setError(
          err instanceof ApiError ? err.message : 'Failed to load activity.',
        ),
      );
  }, [session, id]);

  async function handleSubmit(input: CreateActivityInput) {
    if (!session) return;
    await updateActivity(session.accessToken, id, input);
    router.push(`/activities/${id}`);
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">Edit activity</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {activity && session && (
          <ActivityForm
            accessToken={session.accessToken}
            initialValues={toFormValues(activity)}
            onSubmit={handleSubmit}
            submitLabel="Save changes"
          />
        )}
      </div>
    </AppShell>
  );
}
