'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useDroppable } from '@dnd-kit/core';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import type { PipelineBoardStage } from '@agentcrm/types';
import { formatCurrency } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { DealCard } from './deal-card';

/**
 * One Stage column. `useDroppable` marks it as a valid drop target for
 * `KanbanBoard`'s `DndContext` — `isOver` drives the subtle highlight
 * while a card is dragged over it, standard drag-and-drop affordance.
 *
 * `totalValue` is displayed assuming a single Organization-wide currency
 * (USD by default) — the backend sums raw `value` amounts across a
 * Stage's Deals without currency-aware conversion (no FX rate source
 * exists in this sprint), a documented simplification for
 * single-currency use, consistent with the sprint's MVP scope.
 */
export function KanbanColumn({
  stage,
  pipelineId,
}: {
  stage: PipelineBoardStage;
  pipelineId: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  const accentBorder = stage.isWon
    ? 'border-emerald-500/50'
    : stage.isLost
      ? 'border-destructive/50'
      : 'border-border';

  if (collapsed) {
    return (
      <div className="flex w-10 shrink-0 flex-col items-center gap-3 rounded-lg border bg-muted/30 py-3">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="text-muted-foreground hover:text-foreground"
          title="Expand"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="whitespace-nowrap text-xs font-medium [writing-mode:vertical-rl]">
          {stage.name}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {stage.dealCount}
        </span>
      </div>
    );
  }

  return (
    <div className="flex w-80 shrink-0 flex-col gap-2">
      <div
        className={`flex items-center justify-between border-b-2 px-1 pb-2 ${accentBorder}`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="shrink-0 text-muted-foreground hover:text-foreground"
            title="Collapse"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
          <h3 className="truncate text-sm font-semibold">{stage.name}</h3>
          <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground">
            {stage.dealCount}
          </span>
        </div>
        <Link href={`/deals/new?pipelineId=${pipelineId}&stageId=${stage.id}`}>
          <Button variant="ghost" size="icon-xs" title="Add deal to this stage">
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>

      <p className="px-1 text-xs text-muted-foreground">
        {formatCurrency(stage.totalValue, 'USD')} total
      </p>

      <div
        ref={setNodeRef}
        className={`flex min-h-32 flex-1 flex-col gap-2 rounded-lg p-1.5 transition-colors ${
          isOver ? 'bg-secondary/60' : ''
        }`}
      >
        {stage.deals.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
            No deals
          </p>
        ) : (
          stage.deals.map((deal) => <DealCard key={deal.id} deal={deal} />)
        )}
      </div>
    </div>
  );
}
