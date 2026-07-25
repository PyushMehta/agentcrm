'use client';

import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import type {
  DealBoardCard,
  PipelineBoard as PipelineBoardShape,
} from '@agentcrm/types';
import { moveDeal, ApiError } from '@/lib/api-client';
import { KanbanColumn } from './kanban-column';
import { DealCard } from './deal-card';

/**
 * The Kanban board: `DndContext` owns the drag lifecycle, `KanbanColumn`
 * is the drop target per Stage, `DealCard` is the draggable per Deal.
 *
 * Optimistic UI: dropping a card moves it in local state immediately
 * (`moveCardBetweenStages`, including re-deriving `status` from the
 * destination Stage's `isWon`/`isLost` — the same rule
 * DealsService.deriveStatusFields applies server-side) and calls
 * `PATCH /deals/:id/move` in the background. A failed request reverts to
 * the board snapshot taken before the drop and surfaces an inline error
 * — the card snaps back rather than leaving the UI showing a move that
 * never actually happened server-side.
 *
 * `PointerSensor`'s `activationConstraint: { distance: 8 }` is what lets
 * `DealCard`'s internal `Link` still work as a plain click — see that
 * component's comment.
 */
export function KanbanBoard({
  accessToken,
  board,
  onBoardChange,
  pipelineId,
}: {
  accessToken: string;
  board: PipelineBoardShape;
  onBoardChange: (board: PipelineBoardShape) => void;
  pipelineId: string;
}) {
  const [activeDeal, setActiveDeal] = useState<DealBoardCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  function handleDragStart(event: DragStartEvent) {
    const dealId = String(event.active.id);
    const deal =
      board.stages.flatMap((s) => s.deals).find((d) => d.id === dealId) ?? null;
    setActiveDeal(deal);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveDeal(null);
    const { active, over } = event;
    if (!over) return;

    const dealId = String(active.id);
    const targetStageId = String(over.id);
    const sourceStage = board.stages.find((s) =>
      s.deals.some((d) => d.id === dealId),
    );
    if (!sourceStage || sourceStage.id === targetStageId) return;

    const previousBoard = board;
    const optimisticBoard = moveCardBetweenStages(
      board,
      dealId,
      sourceStage.id,
      targetStageId,
    );
    onBoardChange(optimisticBoard);
    setError(null);

    moveDeal(accessToken, dealId, { stageId: targetStageId }).catch((err) => {
      onBoardChange(previousBoard);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to move deal — reverted.',
      );
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-4">
          {board.stages.map((stage) => (
            <KanbanColumn
              key={stage.id}
              stage={stage}
              pipelineId={pipelineId}
            />
          ))}
        </div>
        <DragOverlay>
          {activeDeal && <DealCard deal={activeDeal} isOverlay />}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function moveCardBetweenStages(
  board: PipelineBoardShape,
  dealId: string,
  fromStageId: string,
  toStageId: string,
): PipelineBoardShape {
  const fromStage = board.stages.find((s) => s.id === fromStageId);
  const toStage = board.stages.find((s) => s.id === toStageId);
  const deal = fromStage?.deals.find((d) => d.id === dealId);
  if (!fromStage || !toStage || !deal) return board;

  const derivedStatus = toStage.isWon
    ? 'WON'
    : toStage.isLost
      ? 'LOST'
      : 'OPEN';
  const movedDeal: DealBoardCard = {
    ...deal,
    stageId: toStageId,
    status: derivedStatus,
  };

  return {
    ...board,
    stages: board.stages.map((stage) => {
      if (stage.id === fromStageId) {
        const remaining = stage.deals.filter((d) => d.id !== dealId);
        return {
          ...stage,
          deals: remaining,
          dealCount: remaining.length,
          totalValue: sumValues(remaining),
        };
      }
      if (stage.id === toStageId) {
        const updated = [movedDeal, ...stage.deals];
        return {
          ...stage,
          deals: updated,
          dealCount: updated.length,
          totalValue: sumValues(updated),
        };
      }
      return stage;
    }),
  };
}

function sumValues(deals: DealBoardCard[]): string {
  return deals
    .reduce(
      (sum, d) => sum + (d.value ? BigInt(d.value) : BigInt(0)),
      BigInt(0),
    )
    .toString();
}
