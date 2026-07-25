'use client';

import Link from 'next/link';
import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import type { DealBoardCard } from '@agentcrm/types';
import { formatCurrency } from '@/lib/format';
import { DealPriorityBadge } from './deal-priority-badge';

const CLOSE_DATE_FORMATTER = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
});

/**
 * One Kanban card. Draggable via `@dnd-kit/core`'s `useDraggable` — the
 * board's `PointerSensor` uses a distance-based activation constraint
 * (see kanban-board.tsx) specifically so a plain click still reaches the
 * `Link` underneath without needing manual `stopPropagation` tricks: a
 * click that doesn't move the pointer past the threshold never starts a
 * drag at all.
 *
 * `isOverlay` renders a static, non-interactive clone for `DragOverlay`
 * — the floating copy that follows the cursor while dragging, per
 * dnd-kit's standard pattern (the original card in the list gets
 * `opacity-40` instead of disappearing, so the layout doesn't jump).
 */
export function DealCard({
  deal,
  isOverlay = false,
}: {
  deal: DealBoardCard;
  isOverlay?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: deal.id,
      disabled: isOverlay,
    });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm shadow-sm transition-shadow ${
        isOverlay
          ? 'w-72 cursor-grabbing shadow-lg'
          : `cursor-grab touch-none hover:shadow-md active:cursor-grabbing ${isDragging ? 'opacity-40' : ''}`
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <Link
          href={`/deals/${deal.id}`}
          className="font-medium leading-snug hover:underline"
          // Dragging is pointer-based (see PointerSensor's activation
          // distance); a real click never fires a drag, so this Link
          // works normally without any special-casing here.
        >
          {deal.name}
        </Link>
        <DealPriorityBadge priority={deal.priority} />
      </div>

      {deal.company && (
        <p className="truncate text-xs text-muted-foreground">
          {deal.company.name}
        </p>
      )}

      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-foreground">
          {formatCurrency(deal.value, deal.currency)}
        </span>
        {deal.expectedCloseDate && (
          <span className="text-muted-foreground">
            {CLOSE_DATE_FORMATTER.format(new Date(deal.expectedCloseDate))}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-medium text-secondary-foreground">
          {deal.owner.name.charAt(0).toUpperCase()}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {deal.owner.name}
        </span>
      </div>
    </div>
  );
}
