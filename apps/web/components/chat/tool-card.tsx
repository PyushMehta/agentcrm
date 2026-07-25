'use client';

import { Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** `create_activity` → `Create Activity` — no hardcoded per-tool label
 * list to keep in sync as tools are added; the Tool Registry's own
 * `name` is always the source of truth. */
function humanizeToolName(name: string): string {
  return name
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * The write-tool confirmation card — shown when `POST /agent/decide`
 * returns `requiresConfirmation: true`. Nothing has executed yet; this
 * is purely a proposal the user reviews before `POST /agent/confirm`
 * (Confirm) or a local-only discard (Cancel — no backend call, since
 * nothing was ever run). See README.md "AI Agent §Confirmation flow."
 */
export function ToolCard({
  tool,
  toolArguments,
  isConfirming,
  onConfirm,
  onCancel,
}: {
  tool: string;
  toolArguments: Record<string, unknown>;
  isConfirming: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const entries = Object.entries(toolArguments);

  return (
    <Card className="border-amber-500/40 dark:border-amber-500/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Wrench className="h-4 w-4 text-amber-600 dark:text-amber-500" />
          Confirm: {humanizeToolName(tool)}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="rounded-md border bg-muted/30 p-2 text-xs">
          {entries.length === 0 ? (
            <p className="text-muted-foreground">No arguments.</p>
          ) : (
            entries.map(([key, value]) => (
              <div key={key} className="flex justify-between gap-3 py-0.5">
                <span className="shrink-0 font-medium text-muted-foreground">
                  {key}
                </span>
                <span className="truncate text-right">{String(value)}</span>
              </div>
            ))
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          This will change data in your CRM. Review the arguments above before
          confirming.
        </p>
        <div className="flex gap-2">
          <Button size="sm" disabled={isConfirming} onClick={onConfirm}>
            {isConfirming ? 'Running…' : 'Confirm'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={isConfirming}
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
