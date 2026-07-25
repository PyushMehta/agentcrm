'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type {
  DealPriority,
  OrganizationMember,
  Pipeline,
  PipelineBoard as PipelineBoardShape,
} from '@agentcrm/types';
import { DEAL_PRIORITIES } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listPipelines,
  getPipelineBoard,
  listOrganizationMembers,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { KanbanBoard } from '@/components/deals/kanban-board';

const ALL = '__all__';

/** useSearchParams() requires a Suspense boundary — see Sprint 2's
 * app/contacts/new/page.tsx for the "why." AppShell renders outside it
 * so its own auth-redirect effect still runs immediately. */
export default function DealsBoardPageWrapper() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <DealsBoardPage />
      </Suspense>
    </AppShell>
  );
}

/**
 * The primary Deals surface — a Kanban board, not a CRUD table, per this
 * sprint's explicit requirement. Loads the Organization's Pipelines
 * once, lets the user switch between them, and re-fetches
 * `GET /pipelines/:id/board` whenever the active Pipeline or any filter
 * changes. `KanbanBoard` owns the drag-and-drop lifecycle and optimistic
 * move; this page owns data-fetching, filters, and the loading/empty/
 * error states around it.
 */
function DealsBoardPage() {
  const { session } = useAuth();
  // Populated by the Pipeline Manager's "View board" quick action
  // (?pipelineId=).
  const initialPipelineId = useSearchParams().get('pipelineId') ?? '';
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [pipelineId, setPipelineId] = useState(initialPipelineId);
  const [board, setBoard] = useState<PipelineBoardShape | null>(null);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [search, setSearch] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [priority, setPriority] = useState('');
  const [isLoadingPipelines, setIsLoadingPipelines] = useState(true);
  const [isLoadingBoard, setIsLoadingBoard] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    Promise.all([
      listPipelines(session.accessToken, { limit: 100 }),
      listOrganizationMembers(session.accessToken),
    ])
      .then(([pipelinesResult, membersResult]) => {
        if (cancelled) return;
        setPipelines(pipelinesResult.data);
        setMembers(membersResult);
        if (pipelinesResult.data.length > 0) {
          setPipelineId((current) => current || pipelinesResult.data[0].id);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setIsLoadingPipelines(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    if (!session || !pipelineId) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoadingBoard(true);
      setError(null);
      try {
        const result = await getPipelineBoard(accessToken, pipelineId, {
          search: search || undefined,
          ownerId: ownerId || undefined,
          priority: (priority || undefined) as DealPriority | undefined,
        });
        if (!cancelled) setBoard(result);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : 'Failed to load board.',
          );
        }
      } finally {
        if (!cancelled) setIsLoadingBoard(false);
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session, pipelineId, search, ownerId, priority]);

  const hasFilters = Boolean(search || ownerId || priority);
  const boardIsEmpty = board
    ? board.stages.every((s) => s.dealCount === 0)
    : false;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Deals</h1>
          <p className="text-sm text-muted-foreground">
            Track opportunities through your sales pipeline.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/pipelines">
            <Button variant="outline">Manage pipelines</Button>
          </Link>
          <Link
            href={
              pipelineId ? `/deals/new?pipelineId=${pipelineId}` : '/deals/new'
            }
          >
            <Button disabled={!pipelineId}>New deal</Button>
          </Link>
        </div>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {!isLoadingPipelines && pipelines.length === 0 ? (
        <EmptyPipelinesState />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <FilterField label="Pipeline">
              <Select
                items={Object.fromEntries(pipelines.map((p) => [p.id, p.name]))}
                value={pipelineId}
                onValueChange={(v) => v && setPipelineId(v)}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {pipelines.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label="Search">
              <Input
                placeholder="Deal, company, contact, owner…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-64"
              />
            </FilterField>

            <FilterField label="Owner">
              <Select
                items={{
                  [ALL]: 'All owners',
                  ...Object.fromEntries(members.map((m) => [m.id, m.name])),
                }}
                value={ownerId || ALL}
                onValueChange={(v) =>
                  setOwnerId(v === ALL || v === null ? '' : v)
                }
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All owners</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label="Priority">
              <Select
                items={{
                  [ALL]: 'All priorities',
                  ...Object.fromEntries(DEAL_PRIORITIES.map((p) => [p, p])),
                }}
                value={priority || ALL}
                onValueChange={(v) =>
                  setPriority(v === ALL || v === null ? '' : v)
                }
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All priorities</SelectItem>
                  {DEAL_PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
          </div>

          {isLoadingBoard && !board ? (
            <BoardSkeleton />
          ) : board ? (
            boardIsEmpty && !hasFilters ? (
              <EmptyBoardState pipelineId={pipelineId} />
            ) : (
              <KanbanBoard
                accessToken={session!.accessToken}
                board={board}
                onBoardChange={setBoard}
                pipelineId={pipelineId}
              />
            )
          ) : null}
        </>
      )}
    </div>
  );
}

function FilterField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {[0, 1, 2, 3].map((col) => (
        <div key={col} className="flex w-80 shrink-0 flex-col gap-2">
          <div className="h-5 w-24 animate-pulse rounded bg-muted" />
          <div className="flex flex-col gap-2">
            {[0, 1].map((card) => (
              <div
                key={card}
                className="h-28 animate-pulse rounded-lg border bg-muted/40"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyPipelinesState() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-12 text-center">
      <p className="text-sm font-medium">No pipelines yet</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        Create a Pipeline to start tracking deals — it comes pre-loaded with a
        sensible set of stages (Lead through Won/Lost) that you can rename or
        reorder anytime.
      </p>
      <Link href="/pipelines/new">
        <Button>Create your first pipeline</Button>
      </Link>
    </div>
  );
}

function EmptyBoardState({ pipelineId }: { pipelineId: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-12 text-center">
      <p className="text-sm font-medium">No deals in this pipeline yet</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        Log your first opportunity to see it appear as a card on the board.
      </p>
      <Link href={`/deals/new?pipelineId=${pipelineId}`}>
        <Button>Create your first deal</Button>
      </Link>
    </div>
  );
}
