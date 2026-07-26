'use client';

import { useEffect, useState } from 'react';
import type { Deal, Lead } from '@agentcrm/types';
import { listDeals, convertLead, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const NO_DEAL = '__none__';
const DEAL_LIST_LIMIT = 50;

/**
 * "Convert Lead to Active Contact" — the one confirmation surface for
 * `POST /leads/:id/convert`. The Deal picker lists the Organization's
 * open Deals (fetched once, when the modal opens, capped at 50 — the
 * same "don't fetch until it's actually needed" posture as
 * `LeadScoringCard`'s click-to-generate AI button, just for a plain
 * REST list instead of an AI call).
 */
export function ConvertLeadModal({
  open,
  onOpenChange,
  accessToken,
  lead,
  onConverted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string;
  lead: Lead;
  onConverted: () => void;
}) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [selectedDealId, setSelectedDealId] = useState<string>(NO_DEAL);
  const [isConverting, setIsConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    listDeals(accessToken, { status: 'OPEN', limit: DEAL_LIST_LIMIT })
      .then((result) => {
        if (!cancelled) setDeals(result.data);
      })
      .catch(() => {
        // Non-fatal — the Deal picker just stays empty; conversion
        // without a Deal link still works fine.
      });
    return () => {
      cancelled = true;
    };
  }, [open, accessToken]);

  async function handleConfirm() {
    setIsConverting(true);
    setError(null);
    try {
      await convertLead(accessToken, lead.id, {
        dealId: selectedDealId === NO_DEAL ? undefined : selectedDealId,
      });
      onConverted();
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to convert lead.',
      );
    } finally {
      setIsConverting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader onClose={() => onOpenChange(false)}>
          <DialogTitle>Convert Lead to Active Contact</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3 text-sm">
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="font-medium">
              {lead.firstName} {lead.lastName}
            </p>
            {lead.email && (
              <p className="text-muted-foreground">{lead.email}</p>
            )}
            {lead.company && (
              <p className="text-muted-foreground">{lead.company.name}</p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              Current score: {lead.leadScore ?? 'not scored'}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-muted-foreground">
              Link to an existing Deal (optional)
            </label>
            <Select
              items={{
                [NO_DEAL]: "Don't link to a Deal",
                ...Object.fromEntries(deals.map((d) => [d.id, d.name])),
              }}
              value={selectedDealId}
              onValueChange={(v) => setSelectedDealId(v ?? NO_DEAL)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Don't link to a Deal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_DEAL}>
                  Don&rsquo;t link to a Deal
                </SelectItem>
                {deals.map((deal) => (
                  <SelectItem key={deal.id} value={deal.id}>
                    {deal.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {error && <p className="text-destructive">{error}</p>}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void handleConfirm()} disabled={isConverting}>
            {isConverting ? 'Converting…' : 'Convert to Active'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
