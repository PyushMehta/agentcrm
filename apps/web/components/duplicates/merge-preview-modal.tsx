'use client';

import { useEffect, useState } from 'react';
import type {
  MergeEntityType,
  MergePreviewResult,
  MergeStrategy,
} from '@agentcrm/types';
import { previewMerge, executeMerge, ApiError } from '@/lib/api-client';
import { recordDisplayName } from '@/lib/merge-record-display';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

/**
 * Side-by-side source/target comparison with an editable, per-field
 * merge strategy — the brief's own "Changes in real-time as user edits
 * the merge strategy." The preview is fetched ONCE on open; every
 * toggle after that recomputes the displayed merged value entirely
 * client-side (both sides of every changed field are already in
 * `preview.fieldsAffected`) rather than re-calling `POST
 * /merge/preview` on every click — snappier, and the full strategy is
 * still sent to `POST /merge/execute` at the end so the server
 * re-derives the authoritative result rather than trusting anything
 * computed here.
 */
export function MergePreviewModal({
  open,
  onOpenChange,
  accessToken,
  entityType,
  sourceId,
  targetId,
  onMerged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string;
  entityType: MergeEntityType;
  sourceId: string;
  targetId: string;
  onMerged: () => void;
}) {
  const [preview, setPreview] = useState<MergePreviewResult | null>(null);
  const [fieldWinners, setFieldWinners] = useState<
    Record<string, 'source' | 'target'>
  >({});
  const [tagsStrategy, setTagsStrategy] = useState<
    'union' | 'source' | 'target'
  >('union');
  const [customFieldsStrategy, setCustomFieldsStrategy] = useState<
    'source' | 'target' | 'merge'
  >('merge');
  const [isLoading, setIsLoading] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    function run() {
      setIsLoading(true);
      setError(null);
      previewMerge(accessToken, { entityType, sourceId, targetId })
        .then((result) => {
          setPreview(result);
          const winners: Record<string, 'source' | 'target'> = {};
          for (const [field, diff] of Object.entries(result.fieldsAffected)) {
            if (field === 'tags' || field === 'customFields') continue;
            winners[field] = diff.winner;
          }
          setFieldWinners(winners);
        })
        .catch((err) =>
          setError(err instanceof ApiError ? err.message : 'Preview failed.'),
        )
        .finally(() => setIsLoading(false));
    }
    run();
  }, [open, accessToken, entityType, sourceId, targetId]);

  function buildStrategy(): MergeStrategy {
    return {
      fields: fieldWinners,
      tags: tagsStrategy,
      customFields: customFieldsStrategy,
    };
  }

  async function handleMerge() {
    setIsMerging(true);
    setError(null);
    try {
      await executeMerge(accessToken, {
        entityType,
        sourceId,
        targetId,
        mergeStrategy: buildStrategy(),
      });
      onMerged();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Merge failed.');
    } finally {
      setIsMerging(false);
    }
  }

  const fieldKeys = preview
    ? Object.keys(preview.fieldsAffected).filter(
        (f) => f !== 'tags' && f !== 'customFields',
      )
    : [];
  const hasTagsDiff = Boolean(preview?.fieldsAffected.tags);
  const hasCustomFieldsDiff = Boolean(preview?.fieldsAffected.customFields);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader onClose={() => onOpenChange(false)}>
          <DialogTitle>Merge preview</DialogTitle>
        </DialogHeader>

        {isLoading && (
          <p className="text-sm text-muted-foreground">Loading preview…</p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}

        {preview && !isLoading && (
          <div className="flex flex-col gap-4 text-sm">
            <div className="grid grid-cols-3 gap-2 text-xs font-medium text-muted-foreground">
              <span>Field</span>
              <span>
                Source — {recordDisplayName(entityType, preview.sourceRecord)}
              </span>
              <span>
                Target — {recordDisplayName(entityType, preview.targetRecord)}{' '}
                (kept)
              </span>
            </div>

            {fieldKeys.length === 0 && !hasTagsDiff && !hasCustomFieldsDiff && (
              <p className="text-muted-foreground">
                No field differences — target already matches source on every
                mergeable field.
              </p>
            )}

            {fieldKeys.map((field) => {
              const diff = preview.fieldsAffected[field];
              const winner = fieldWinners[field] ?? diff.winner;
              return (
                <div
                  key={field}
                  className="grid grid-cols-3 items-center gap-2"
                >
                  <span className="font-medium">{field}</span>
                  <FieldOption
                    value={diff.source}
                    selected={winner === 'source'}
                    onSelect={() =>
                      setFieldWinners((prev) => ({
                        ...prev,
                        [field]: 'source',
                      }))
                    }
                  />
                  <FieldOption
                    value={diff.target}
                    selected={winner === 'target'}
                    onSelect={() =>
                      setFieldWinners((prev) => ({
                        ...prev,
                        [field]: 'target',
                      }))
                    }
                  />
                </div>
              );
            })}

            {hasTagsDiff && (
              <div className="flex items-center justify-between gap-2 border-t pt-3">
                <span className="font-medium">Tags</span>
                <StrategyPicker
                  options={['union', 'source', 'target']}
                  value={tagsStrategy}
                  onChange={(v) => setTagsStrategy(v as typeof tagsStrategy)}
                />
              </div>
            )}

            {hasCustomFieldsDiff && (
              <div className="flex items-center justify-between gap-2 border-t pt-3">
                <span className="font-medium">Custom fields</span>
                <StrategyPicker
                  options={['merge', 'source', 'target']}
                  value={customFieldsStrategy}
                  onChange={(v) =>
                    setCustomFieldsStrategy(v as typeof customFieldsStrategy)
                  }
                />
              </div>
            )}

            <div className="flex flex-wrap gap-2 border-t pt-3">
              <Badge variant="outline">
                {preview.relatedRecordsImpact.activitiesAffected} Activities
              </Badge>
              <Badge variant="outline">
                {preview.relatedRecordsImpact.dealsAffected} Deals
              </Badge>
              <Badge variant="outline">
                {preview.relatedRecordsImpact.emailMessagesAffected} Emails
              </Badge>
              <Badge variant="outline">
                {preview.relatedRecordsImpact.notificationsAffected}{' '}
                Notifications
              </Badge>
            </div>

            <p className="text-xs text-muted-foreground">
              This merge is permanent — the source record will be soft-deleted
              and cannot be un-merged. It will always be recorded in the merge
              history audit trail.
            </p>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={() => void handleMerge()} disabled={isMerging}>
                {isMerging ? 'Merging…' : 'Confirm merge'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FieldOption({
  value,
  selected,
  onSelect,
}: {
  value: unknown;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`truncate rounded-md border px-2 py-1 text-left text-xs ${
        selected
          ? 'border-primary bg-primary/10 font-medium'
          : 'border-transparent hover:border-border'
      }`}
    >
      {formatValue(value)}
    </button>
  );
}

function StrategyPicker<T extends string>({
  options,
  value,
  onChange,
}: {
  options: T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex gap-1">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={`rounded-md border px-2 py-1 text-xs capitalize ${
            value === option
              ? 'border-primary bg-primary/10 font-medium'
              : 'border-transparent hover:border-border'
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return value.join(', ') || '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
