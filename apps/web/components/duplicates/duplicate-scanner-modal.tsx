'use client';

import { useEffect, useState } from 'react';
import type { DuplicateMatch, MergeEntityType } from '@agentcrm/types';
import { MERGE_ENTITY_TYPES } from '@agentcrm/types';
import { scanDuplicates, ApiError } from '@/lib/api-client';
import { recordDisplayName } from '@/lib/merge-record-display';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MergePreviewModal } from './merge-preview-modal';

/**
 * Scan → results list → click a pair → `MergePreviewModal`. When
 * `fixedEntityType`/`recordId` are given (the "Check for duplicates"
 * button on a Contact/Company/Deal detail page — see that page's own
 * wiring), the entity-type picker is hidden and every scan is
 * automatically scoped to that one record via `recordId`, matching the
 * brief's "Pre-filters to this entity type... Defaults to scanning for
 * duplicates of this specific record."
 */
export function DuplicateScannerModal({
  open,
  onOpenChange,
  accessToken,
  fixedEntityType,
  recordId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string;
  fixedEntityType?: MergeEntityType;
  recordId?: string;
}) {
  const [entityType, setEntityType] = useState<MergeEntityType>(
    fixedEntityType ?? 'CONTACT',
  );
  const [scoreThreshold, setScoreThreshold] = useState('75');
  const [method, setMethod] = useState<'ai' | 'rules' | 'both'>('both');
  const [matches, setMatches] = useState<DuplicateMatch[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewPair, setReviewPair] = useState<{
    sourceId: string;
    targetId: string;
  } | null>(null);

  useEffect(() => {
    function run() {
      if (open && fixedEntityType) setEntityType(fixedEntityType);
      if (!open) {
        setMatches([]);
        setError(null);
      }
    }
    run();
  }, [open, fixedEntityType]);

  async function handleScan() {
    setIsScanning(true);
    setError(null);
    try {
      const result = await scanDuplicates(accessToken, {
        entityType,
        scoreThreshold: Number(scoreThreshold),
        method,
        recordId,
        limit: 20,
      });
      setMatches(result.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Scan failed.');
    } finally {
      setIsScanning(false);
    }
  }

  return (
    <>
      <Dialog open={open && !reviewPair} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader onClose={() => onOpenChange(false)}>
            <DialogTitle>
              {recordId ? 'Check for duplicates' : 'Scan for duplicates'}
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-wrap items-end gap-3">
            {!fixedEntityType && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-muted-foreground">
                  Entity type
                </label>
                <Select
                  items={Object.fromEntries(
                    MERGE_ENTITY_TYPES.map((t) => [t, t]),
                  )}
                  value={entityType}
                  onValueChange={(v) =>
                    setEntityType((v ?? 'CONTACT') as MergeEntityType)
                  }
                >
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MERGE_ENTITY_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-muted-foreground">
                Score threshold
              </label>
              <Input
                type="number"
                min={0}
                max={100}
                value={scoreThreshold}
                onChange={(e) => setScoreThreshold(e.target.value)}
                className="w-24"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-muted-foreground">Method</label>
              <Select
                items={{
                  both: 'AI + Rules',
                  ai: 'AI only',
                  rules: 'Rules only',
                }}
                value={method}
                onValueChange={(v) =>
                  setMethod((v ?? 'both') as 'ai' | 'rules' | 'both')
                }
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="both">AI + Rules</SelectItem>
                  <SelectItem value="ai">AI only</SelectItem>
                  <SelectItem value="rules">Rules only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={() => void handleScan()} disabled={isScanning}>
              {isScanning ? 'Scanning…' : 'Scan'}
            </Button>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex flex-col gap-2">
            {matches.length === 0 && !isScanning && (
              <p className="text-sm text-muted-foreground">
                No results yet — run a scan.
              </p>
            )}
            {matches.map((match) => (
              <div
                key={`${match.id1}-${match.id2}`}
                className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">
                      {recordDisplayName(entityType, match.record1)}
                    </span>
                    <span className="text-muted-foreground">↔</span>
                    <span className="font-medium">
                      {recordDisplayName(entityType, match.record2)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {match.reasoning}
                  </p>
                  <div className="flex gap-1.5">
                    {match.matchedFields.map((field) => (
                      <Badge key={field} variant="outline" className="text-xs">
                        {field}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Badge>{match.combinedScore}/100</Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setReviewPair({
                        sourceId: match.id1,
                        targetId: match.id2,
                      })
                    }
                  >
                    Review merge
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {reviewPair && (
        <MergePreviewModal
          open={Boolean(reviewPair)}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setReviewPair(null);
          }}
          accessToken={accessToken}
          entityType={entityType}
          sourceId={reviewPair.sourceId}
          targetId={reviewPair.targetId}
          onMerged={() => {
            setReviewPair(null);
            void handleScan();
          }}
        />
      )}
    </>
  );
}
