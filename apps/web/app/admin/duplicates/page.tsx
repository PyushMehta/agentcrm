'use client';

import { useState } from 'react';
import type { MergeEntityType } from '@agentcrm/types';
import { MERGE_ENTITY_TYPES } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DuplicateScannerModal } from '@/components/duplicates/duplicate-scanner-modal';
import { MergeHistoryTable } from '@/components/duplicates/merge-history-table';

/**
 * Sprint 18 — Duplicate Detection & Merge. Same hand-rolled tab-bar
 * pattern Sprint 16/17 established (no dedicated `Tabs` UI primitive
 * in this codebase). The general, not-scoped-to-one-record entry point
 * for scanning; the per-record entry point is the "Check for
 * duplicates" button on a Contact/Company/Deal detail page (see those
 * pages' own wiring), which opens the same `DuplicateScannerModal`
 * pre-scoped via `recordId`.
 */
export default function DuplicatesPage() {
  const { session } = useAuth();
  const [activeTab, setActiveTab] = useState<MergeEntityType>('CONTACT');
  const [scannerOpen, setScannerOpen] = useState(false);

  if (!session) {
    return (
      <AppShell>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              Duplicate Detection &amp; Merge
            </h1>
            <p className="text-sm text-muted-foreground">
              Find and consolidate duplicate Contacts, Companies, or Deals —
              AI-scored by default, with a rule-based fallback.
            </p>
          </div>
          <Button onClick={() => setScannerOpen(true)}>
            Scan for duplicates
          </Button>
        </div>

        <div className="flex gap-1 border-b">
          {MERGE_ENTITY_TYPES.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'rounded-t-md px-3 py-2 text-sm font-medium transition-colors',
                activeTab === tab
                  ? 'border-b-2 border-primary text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Merge history</CardTitle>
          </CardHeader>
          <CardContent>
            <MergeHistoryTable
              accessToken={session.accessToken}
              entityType={activeTab}
            />
          </CardContent>
        </Card>
      </div>

      <DuplicateScannerModal
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        accessToken={session.accessToken}
      />
    </AppShell>
  );
}
