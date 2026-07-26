'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';
import { cn } from '@/lib/utils';
import { ImportWizard } from '@/components/import-export/import-wizard';
import { ExportPanel } from '@/components/import-export/export-panel';
import { ImportHistoryTable } from '@/components/import-export/import-history-table';
import { FieldMappingsPanel } from '@/components/import-export/field-mappings-panel';

const TABS = [
  { key: 'import', label: 'Import' },
  { key: 'export', label: 'Export' },
  { key: 'history', label: 'History' },
  { key: 'mappings', label: 'Field Mappings' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

/**
 * Sprint 16 — CSV/JSON Import & Export. No dedicated `Tabs` UI
 * primitive exists in this codebase (see `components/ui/`) — a plain
 * button group + local `activeTab` state is a hand-rolled equivalent,
 * same "no new dependency for something this simple" posture as
 * Sprint 13's `Dialog`.
 */
export default function ImportExportPage() {
  const { session } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('import');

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
        <div>
          <h1 className="text-xl font-bold tracking-tight">Import / Export</h1>
          <p className="text-sm text-muted-foreground">
            Bring in Contacts, Companies, or Deals from a CSV/JSON file, or
            export your data for backup and portability.
          </p>
        </div>

        <div className="flex gap-1 border-b">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'rounded-t-md px-3 py-2 text-sm font-medium transition-colors',
                activeTab === tab.key
                  ? 'border-b-2 border-primary text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'import' && (
          <ImportWizard accessToken={session.accessToken} />
        )}
        {activeTab === 'export' && (
          <ExportPanel accessToken={session.accessToken} />
        )}
        {activeTab === 'history' && (
          <ImportHistoryTable accessToken={session.accessToken} />
        )}
        {activeTab === 'mappings' && (
          <FieldMappingsPanel accessToken={session.accessToken} />
        )}
      </div>
    </AppShell>
  );
}
