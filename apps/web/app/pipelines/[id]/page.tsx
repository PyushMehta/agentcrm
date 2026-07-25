'use client';

import { use, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { Pipeline, PipelineStage } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  getPipeline,
  updatePipeline,
  createStage,
  updateStage,
  deleteStage,
  getPipelineSummary,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PipelineForm } from '@/components/pipelines/pipeline-form';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';

/**
 * Pipeline Settings — rename/archive the Pipeline itself, and manage its
 * Stages: add, rename, delete, and reorder. Reordering uses simple
 * up/down buttons (calling `PATCH /stages/:id` with an adjusted `order`)
 * rather than drag-and-drop — this sprint's drag-and-drop requirement is
 * explicitly about the Kanban board's Deal cards; Stage reordering here
 * is a lower-frequency admin action where a precise, unambiguous button
 * click is arguably better UX than a drag gesture, and keeps this
 * already-large sprint's frontend surface focused on its flagship
 * interaction rather than duplicating drag-and-drop for a second,
 * unrelated purpose.
 */
export default function PipelineSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const [pipeline, setPipeline] = useState<Pipeline | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newStageName, setNewStageName] = useState('');
  const [isAddingStage, setIsAddingStage] = useState(false);
  const [renamingStageId, setRenamingStageId] = useState<string | null>(null);

  async function reload(accessToken: string) {
    try {
      setPipeline(await getPipeline(accessToken, id));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to load pipeline.',
      );
    }
  }

  useEffect(() => {
    if (!session) return;
    const accessToken = session.accessToken;
    async function run() {
      await reload(accessToken);
    }
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, id]);

  async function handleRename(input: { name: string; description?: string }) {
    if (!session) return;
    await updatePipeline(session.accessToken, id, input);
    await reload(session.accessToken);
  }

  async function handleArchiveToggle() {
    if (!session || !pipeline) return;
    try {
      await updatePipeline(session.accessToken, id, {
        archived: !pipeline.archived,
      });
      await reload(session.accessToken);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to update pipeline.',
      );
    }
  }

  async function handleAddStage(event: FormEvent) {
    event.preventDefault();
    if (!session || !newStageName.trim()) return;
    setIsAddingStage(true);
    setError(null);
    try {
      await createStage(session.accessToken, id, { name: newStageName.trim() });
      setNewStageName('');
      await reload(session.accessToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add stage.');
    } finally {
      setIsAddingStage(false);
    }
  }

  async function handleMoveStage(stage: PipelineStage, direction: -1 | 1) {
    if (!session) return;
    setError(null);
    try {
      await updateStage(session.accessToken, stage.id, {
        order: stage.order + direction,
      });
      await reload(session.accessToken);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to reorder stage.',
      );
    }
  }

  async function handleRenameStage(stage: PipelineStage, name: string) {
    if (!session || !name.trim()) return;
    setError(null);
    try {
      await updateStage(session.accessToken, stage.id, { name: name.trim() });
      setRenamingStageId(null);
      await reload(session.accessToken);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to rename stage.',
      );
    }
  }

  async function handleDeleteStage(stage: PipelineStage) {
    if (!session || !confirm(`Delete stage "${stage.name}"?`)) return;
    setError(null);
    try {
      await deleteStage(session.accessToken, stage.id);
      await reload(session.accessToken);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete stage.',
      );
    }
  }

  return (
    <AppShell>
      <div className="flex max-w-2xl flex-col gap-6">
        <Link
          href="/pipelines"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← Back to pipelines
        </Link>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {pipeline && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">
                  {pipeline.name}
                </h1>
                {pipeline.archived && (
                  <Badge variant="outline" className="mt-1">
                    Archived
                  </Badge>
                )}
              </div>
              <div className="flex gap-2">
                <Link href={`/deals?pipelineId=${pipeline.id}`}>
                  <Button variant="outline">View board</Button>
                </Link>
                <Button
                  variant="outline"
                  onClick={() => void handleArchiveToggle()}
                >
                  {pipeline.archived ? 'Unarchive' : 'Archive'}
                </Button>
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Pipeline details</CardTitle>
              </CardHeader>
              <CardContent>
                <PipelineForm
                  initialValues={{
                    name: pipeline.name,
                    description: pipeline.description ?? '',
                  }}
                  onSubmit={handleRename}
                  submitLabel="Save changes"
                />
              </CardContent>
            </Card>

            {session && (
              <AiSummaryCard
                accessToken={session.accessToken}
                entityId={id}
                fetchSummary={getPipelineSummary}
              />
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Stages</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {pipeline.stages.map((stage, index) => (
                  <StageRow
                    key={stage.id}
                    stage={stage}
                    isFirst={index === 0}
                    isLast={index === pipeline.stages.length - 1}
                    isRenaming={renamingStageId === stage.id}
                    onStartRename={() => setRenamingStageId(stage.id)}
                    onCancelRename={() => setRenamingStageId(null)}
                    onRename={(name) => void handleRenameStage(stage, name)}
                    onMove={(dir) => void handleMoveStage(stage, dir)}
                    onDelete={() => void handleDeleteStage(stage)}
                  />
                ))}

                <form onSubmit={handleAddStage} className="mt-2 flex gap-2">
                  <Input
                    placeholder="New stage name"
                    value={newStageName}
                    onChange={(e) => setNewStageName(e.target.value)}
                    className="flex-1"
                  />
                  <Button
                    type="submit"
                    disabled={isAddingStage || !newStageName.trim()}
                  >
                    Add stage
                  </Button>
                </form>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}

function StageRow({
  stage,
  isFirst,
  isLast,
  isRenaming,
  onStartRename,
  onCancelRename,
  onRename,
  onMove,
  onDelete,
}: {
  stage: PipelineStage;
  isFirst: boolean;
  isLast: boolean;
  isRenaming: boolean;
  onStartRename: () => void;
  onCancelRename: () => void;
  onRename: (name: string) => void;
  onMove: (direction: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [draftName, setDraftName] = useState(stage.name);

  if (isRenaming) {
    return (
      <div className="flex items-center gap-2 rounded-lg border p-2">
        <Input
          autoFocus
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onRename(draftName);
            if (e.key === 'Escape') onCancelRename();
          }}
          className="h-8 flex-1"
        />
        <Button size="sm" onClick={() => onRename(draftName)}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancelRename}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border p-2">
      <div className="flex items-center gap-2">
        <div className="flex flex-col">
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={isFirst}
            className="text-muted-foreground hover:text-foreground disabled:opacity-30"
            title="Move up"
          >
            <ArrowUp className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={isLast}
            className="text-muted-foreground hover:text-foreground disabled:opacity-30"
            title="Move down"
          >
            <ArrowDown className="h-3 w-3" />
          </button>
        </div>
        <button
          type="button"
          onClick={onStartRename}
          className="text-sm font-medium hover:underline"
        >
          {stage.name}
        </button>
        {stage.isWon && (
          <Badge
            variant="outline"
            className="border-emerald-500/50 text-emerald-700 dark:text-emerald-400"
          >
            Won
          </Badge>
        )}
        {stage.isLost && (
          <Badge
            variant="outline"
            className="border-destructive/50 text-destructive"
          >
            Lost
          </Badge>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={onDelete}
        title="Delete stage"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
