'use client';

import { useState } from 'react';
import type { ExportEntityType, ExportFormat } from '@agentcrm/types';
import { EXPORT_ENTITY_TYPES, EXPORT_FORMATS } from '@agentcrm/types';
import { downloadExport, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/**
 * A plain panel, not a separate modal — this tab IS already the
 * "opened" export surface, so a second modal layer on top of it would
 * be redundant nesting. `downloadExport` performs the actual
 * browser-side file save; this component only owns the form state.
 */
export function ExportPanel({ accessToken }: { accessToken: string }) {
  const [entityType, setEntityType] = useState<ExportEntityType>('CONTACT');
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [createdFrom, setCreatedFrom] = useState('');
  const [createdTo, setCreatedTo] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDownload() {
    setIsDownloading(true);
    setError(null);
    try {
      await downloadExport(accessToken, {
        entityType,
        format,
        filters: {
          search: search || undefined,
          status: status || undefined,
          createdFrom: createdFrom
            ? new Date(createdFrom).toISOString()
            : undefined,
          createdTo: createdTo ? new Date(createdTo).toISOString() : undefined,
        },
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Export failed.');
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Export</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-muted-foreground">Entity</label>
            <Select
              items={Object.fromEntries(EXPORT_ENTITY_TYPES.map((t) => [t, t]))}
              value={entityType}
              onValueChange={(v) =>
                setEntityType((v ?? 'CONTACT') as ExportEntityType)
              }
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPORT_ENTITY_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-muted-foreground">Format</label>
            <Select
              items={Object.fromEntries(
                EXPORT_FORMATS.map((f) => [f, f.toUpperCase()]),
              )}
              value={format}
              onValueChange={(v) => setFormat((v ?? 'csv') as ExportFormat)}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPORT_FORMATS.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f.toUpperCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-muted-foreground">Search</label>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-48"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-muted-foreground">Status</label>
            <Input
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              placeholder="e.g. ACTIVE"
              className="w-36"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-muted-foreground">
              Created from
            </label>
            <Input
              type="date"
              value={createdFrom}
              onChange={(e) => setCreatedFrom(e.target.value)}
              className="w-40"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-muted-foreground">Created to</label>
            <Input
              type="date"
              value={createdTo}
              onChange={(e) => setCreatedTo(e.target.value)}
              className="w-40"
            />
          </div>
        </div>

        <Button
          onClick={() => void handleDownload()}
          disabled={isDownloading}
          className="self-start"
        >
          {isDownloading ? 'Preparing…' : 'Download'}
        </Button>
      </CardContent>
    </Card>
  );
}
