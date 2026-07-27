'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Deal, Pipeline } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  deleteDeal,
  getDeal,
  getDealTimeline,
  getDealSummary,
  getDealNextAction,
  getDealCoaching,
  getDealFollowUp,
  getDealRiskAnalysis,
  getPipeline,
  moveDeal,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DealPriorityBadge } from '@/components/deals/deal-priority-badge';
import { EntityTimeline } from '@/components/activities/entity-timeline';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';
import { AiAssistantCard } from '@/components/ai/ai-assistant-card';
import { RecommendationContent } from '@/components/ai/recommendation-content';
import {
  Target,
  GraduationCap,
  ShieldAlert,
  CalendarClock,
} from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { CustomFieldsDisplay } from '@/components/custom-fields/custom-fields-display';
import { DuplicateScannerModal } from '@/components/duplicates/duplicate-scanner-modal';

const STATUS_VARIANT: Record<Deal['status'], 'secondary' | 'outline'> = {
  OPEN: 'secondary',
  WON: 'outline',
  LOST: 'outline',
};

export default function DealDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [deal, setDeal] = useState<Deal | null>(null);
  const [pipeline, setPipeline] = useState<Pipeline | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isMoving, setIsMoving] = useState(false);
  const [isDuplicatesOpen, setIsDuplicatesOpen] = useState(false);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    getDeal(session.accessToken, id)
      .then(async (result) => {
        if (cancelled) return;
        setDeal(result);
        const pipelineResult = await getPipeline(
          session.accessToken,
          result.pipelineId,
        );
        if (!cancelled) setPipeline(pipelineResult);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load deal.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session, id]);

  async function handleDelete() {
    if (!session || !confirm('Delete this deal?')) return;
    await deleteDeal(session.accessToken, id);
    router.push('/deals');
  }

  async function handleMove(stageId: string) {
    if (!session) return;
    setIsMoving(true);
    setError(null);
    try {
      const updated = await moveDeal(session.accessToken, id, { stageId });
      setDeal(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to move deal.');
    } finally {
      setIsMoving(false);
    }
  }

  return (
    <AppShell>
      <div className="flex max-w-2xl flex-col gap-6">
        <Link
          href="/deals"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← Back to deals
        </Link>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {deal && (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight">
                  {deal.name}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge variant={STATUS_VARIANT[deal.status]}>
                    {deal.status}
                  </Badge>
                  <DealPriorityBadge priority={deal.priority} />
                  {deal.tags.map((tag) => (
                    <Badge key={tag} variant="outline">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  variant="outline"
                  onClick={() => setIsDuplicatesOpen(true)}
                >
                  Check for duplicates
                </Button>
                <Link href={`/deals/${deal.id}/edit`}>
                  <Button variant="outline">Edit</Button>
                </Link>
                <Button variant="outline" onClick={() => void handleDelete()}>
                  Delete
                </Button>
              </div>
            </div>

            <Card>
              <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <Field label="Stage">
                  {pipeline && (
                    <Select
                      items={Object.fromEntries(
                        pipeline.stages.map((s) => [s.id, s.name]),
                      )}
                      value={deal.stageId}
                      onValueChange={(v) => v && void handleMove(v)}
                    >
                      <SelectTrigger className="h-7 w-full" disabled={isMoving}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {pipeline.stages.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <Field label="Pipeline">{pipeline?.name}</Field>
                <Field label="Value">
                  {formatCurrency(deal.value, deal.currency)}
                </Field>
                <Field label="Probability">
                  {deal.probability !== null ? `${deal.probability}%` : null}
                </Field>
                <Field label="Company">
                  {deal.company ? (
                    <Link
                      href={`/companies/${deal.company.id}`}
                      className="hover:underline"
                    >
                      {deal.company.name}
                    </Link>
                  ) : null}
                </Field>
                <Field label="Primary contact">
                  {deal.primaryContact ? (
                    <Link
                      href={`/contacts/${deal.primaryContact.id}`}
                      className="hover:underline"
                    >
                      {deal.primaryContact.firstName}{' '}
                      {deal.primaryContact.lastName}
                    </Link>
                  ) : null}
                </Field>
                <Field label="Owner">{deal.owner.name}</Field>
                <Field label="Expected close">
                  {deal.expectedCloseDate
                    ? new Date(deal.expectedCloseDate).toLocaleDateString()
                    : null}
                </Field>
                {deal.status === 'WON' && (
                  <Field label="Won">
                    {deal.wonAt && new Date(deal.wonAt).toLocaleString()}
                  </Field>
                )}
                {deal.status === 'LOST' && (
                  <>
                    <Field label="Lost">
                      {deal.lostAt && new Date(deal.lostAt).toLocaleString()}
                    </Field>
                    <Field label="Lost reason">{deal.closedReason}</Field>
                  </>
                )}
                <Field label="Created by">{deal.createdBy.name}</Field>
                <Field label="Created">
                  {new Date(deal.createdAt).toLocaleString()}
                </Field>
              </CardContent>
              {deal.description && (
                <CardContent className="border-t pt-4 text-sm">
                  <p className="mb-1 font-medium text-muted-foreground">
                    Description
                  </p>
                  <p className="whitespace-pre-wrap">{deal.description}</p>
                </CardContent>
              )}
            </Card>

            {session && (
              <CustomFieldsDisplay
                accessToken={session.accessToken}
                entityType="DEAL"
                customFields={deal.customFields}
              />
            )}

            {session && (
              <AiSummaryCard
                accessToken={session.accessToken}
                entityId={id}
                fetchSummary={getDealSummary}
              />
            )}

            {session && (
              <div className="flex flex-col gap-3">
                <h2 className="text-sm font-medium text-muted-foreground">
                  AI Sales Assistant
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <AiAssistantCard
                    accessToken={session.accessToken}
                    entityId={id}
                    title="Next Best Action"
                    icon={Target}
                    fetchResult={getDealNextAction}
                    renderResult={(result) => (
                      <RecommendationContent result={result} />
                    )}
                  />
                  <AiAssistantCard
                    accessToken={session.accessToken}
                    entityId={id}
                    title="Sales Coaching"
                    icon={GraduationCap}
                    fetchResult={getDealCoaching}
                    renderResult={(result) => (
                      <RecommendationContent result={result} />
                    )}
                  />
                  <AiAssistantCard
                    accessToken={session.accessToken}
                    entityId={id}
                    title="Risk Analysis"
                    icon={ShieldAlert}
                    fetchResult={getDealRiskAnalysis}
                    renderResult={(result) => (
                      <RecommendationContent result={result} />
                    )}
                  />
                  <AiAssistantCard
                    accessToken={session.accessToken}
                    entityId={id}
                    title="Follow-up Suggestion"
                    icon={CalendarClock}
                    fetchResult={getDealFollowUp}
                    renderResult={(result) => (
                      <RecommendationContent result={result} />
                    )}
                  />
                </div>
              </div>
            )}

            {session && (
              <EntityTimeline
                accessToken={session.accessToken}
                fetchTimeline={(page) =>
                  getDealTimeline(session.accessToken, id, { page, limit: 10 })
                }
                logActivityHref={`/activities/new?dealId=${id}`}
              />
            )}

            {session && (
              <DuplicateScannerModal
                open={isDuplicatesOpen}
                onOpenChange={setIsDuplicatesOpen}
                accessToken={session.accessToken}
                fixedEntityType="DEAL"
                recordId={deal.id}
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
