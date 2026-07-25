'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Pin, PinOff } from 'lucide-react';
import type { Activity } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  deleteActivity,
  getActivity,
  getActivitySummary,
  pinActivity,
  unpinActivity,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ActivityIcon } from '@/components/activities/activity-icon';
import { MarkdownContent } from '@/components/activities/markdown-content';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';

const TYPE_LABELS: Record<Activity['type'], string> = {
  NOTE: 'Note',
  MEETING: 'Meeting',
  CALL: 'Call',
  EMAIL: 'Email',
  TASK: 'Task',
  SYSTEM_EVENT: 'System event',
};

export default function ActivityDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPinning, setIsPinning] = useState(false);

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

  async function handleDelete() {
    if (!session || !confirm('Delete this activity?')) return;
    await deleteActivity(session.accessToken, id);
    router.push('/activities');
  }

  async function togglePin() {
    if (!session || !activity) return;
    setIsPinning(true);
    try {
      const updated = activity.pinned
        ? await unpinActivity(session.accessToken, id)
        : await pinActivity(session.accessToken, id);
      setActivity(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update pin.');
    } finally {
      setIsPinning(false);
    }
  }

  return (
    <AppShell>
      <div className="flex max-w-2xl flex-col gap-6">
        <Link
          href="/activities"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← Back to activities
        </Link>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {activity && (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <ActivityIcon type={activity.type} className="mt-0.5" />
                <div className="min-w-0">
                  <h1 className="text-2xl font-bold tracking-tight">
                    {activity.title}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">
                      {TYPE_LABELS[activity.type]}
                    </Badge>
                    <Badge variant="outline">{activity.status}</Badge>
                    {activity.visibility === 'PRIVATE' && (
                      <Badge variant="outline">Private</Badge>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  variant="outline"
                  disabled={isPinning}
                  onClick={() => void togglePin()}
                >
                  {activity.pinned ? (
                    <>
                      <PinOff className="h-4 w-4" /> Unpin
                    </>
                  ) : (
                    <>
                      <Pin className="h-4 w-4" /> Pin
                    </>
                  )}
                </Button>
                <Link href={`/activities/${activity.id}/edit`}>
                  <Button variant="outline">Edit</Button>
                </Link>
                <Button variant="outline" onClick={() => void handleDelete()}>
                  Delete
                </Button>
              </div>
            </div>

            {activity.content && (
              <Card>
                <CardContent className="pt-4">
                  <MarkdownContent content={activity.content} />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <Field label="Contact">
                  {activity.contact ? (
                    <Link
                      href={`/contacts/${activity.contact.id}`}
                      className="hover:underline"
                    >
                      {activity.contact.firstName} {activity.contact.lastName}
                    </Link>
                  ) : null}
                </Field>
                <Field label="Company">
                  {activity.company ? (
                    <Link
                      href={`/companies/${activity.company.id}`}
                      className="hover:underline"
                    >
                      {activity.company.name}
                    </Link>
                  ) : null}
                </Field>
                <Field label="Deal">
                  {activity.deal ? (
                    <Link
                      href={`/deals/${activity.deal.id}`}
                      className="hover:underline"
                    >
                      {activity.deal.name}
                    </Link>
                  ) : null}
                </Field>
                <Field label="Mentions">
                  {activity.mentions.length > 0
                    ? activity.mentions.map((m) => m.name).join(', ')
                    : null}
                </Field>
                <Field label="Created by">{activity.createdBy.name}</Field>
                <Field label="Occurred">
                  {new Date(activity.occurredAt).toLocaleString()}
                </Field>
                <Field label="Logged">
                  {new Date(activity.createdAt).toLocaleString()}
                </Field>
                {activity.updatedAt !== activity.createdAt && (
                  <Field label="Last updated">
                    {new Date(activity.updatedAt).toLocaleString()}
                  </Field>
                )}
                {activity.parentActivityId && (
                  <Field label="Reply to">
                    <Link
                      href={`/activities/${activity.parentActivityId}`}
                      className="hover:underline"
                    >
                      View parent activity
                    </Link>
                  </Field>
                )}
              </CardContent>
            </Card>

            {session && (
              <AiSummaryCard
                accessToken={session.accessToken}
                entityId={id}
                fetchSummary={getActivitySummary}
              />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children ?? '—'}</dd>
    </div>
  );
}
