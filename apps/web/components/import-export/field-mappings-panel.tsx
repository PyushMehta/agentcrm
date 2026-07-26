'use client';

import { useEffect, useState } from 'react';
import type { DataImportEntityType, FieldMappingRecord } from '@agentcrm/types';
import { DATA_IMPORT_ENTITY_TYPES } from '@agentcrm/types';
import {
  listFieldMappings,
  createFieldMapping,
  deleteFieldMapping,
  ApiError,
} from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/**
 * The primary, guided way to save a mapping is inline, at the end of a
 * successful import preview (see `ImportWizard` step 4's "Save this
 * mapping" field) — this panel is the secondary, direct-management
 * surface: see everything saved, delete what's stale, or hand-author
 * one from raw JSON for a source system you already know the column
 * names for without running an import first.
 */
export function FieldMappingsPanel({ accessToken }: { accessToken: string }) {
  const [mappings, setMappings] = useState<FieldMappingRecord[]>([]);
  const [name, setName] = useState('');
  const [entityType, setEntityType] = useState<DataImportEntityType>('CONTACT');
  const [mappingJson, setMappingJson] = useState(
    '{\n  "First Name": "firstName"\n}',
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  function reload() {
    listFieldMappings(accessToken)
      .then(setMappings)
      .catch(() => setMappings([]));
  }

  useEffect(reload, [accessToken]);

  async function handleCreate() {
    setError(null);
    let parsed: Record<string, string>;
    try {
      parsed = JSON.parse(mappingJson) as Record<string, string>;
    } catch {
      setError('Mapping must be valid JSON, e.g. {"First Name": "firstName"}.');
      return;
    }
    setIsSaving(true);
    try {
      await createFieldMapping(accessToken, {
        name,
        entityType,
        mapping: parsed,
      });
      setName('');
      reload();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to save mapping.',
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this field mapping?')) return;
    await deleteFieldMapping(accessToken, id);
    reload();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Field mappings</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex flex-col gap-2">
          {mappings.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No saved mappings yet.
            </p>
          ) : (
            mappings.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-md border p-2 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium">{m.name}</span>
                  <Badge variant="outline">{m.entityType}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {Object.keys(m.mapping).length} column(s)
                  </span>
                </div>
                <button
                  onClick={() => void handleDelete(m.id)}
                  className="text-xs text-destructive hover:underline"
                >
                  Delete
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-col gap-2 border-t pt-4">
          <p className="text-sm font-medium">Create a mapping</p>
          <div className="flex flex-wrap gap-3">
            <Input
              placeholder="Name (e.g. HubSpot)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-56"
            />
            <Select
              items={Object.fromEntries(
                DATA_IMPORT_ENTITY_TYPES.map((t) => [t, t]),
              )}
              value={entityType}
              onValueChange={(v) =>
                setEntityType((v ?? 'CONTACT') as DataImportEntityType)
              }
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATA_IMPORT_ENTITY_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Textarea
            value={mappingJson}
            onChange={(e) => setMappingJson(e.target.value)}
            rows={4}
            className="font-mono text-xs"
          />
          <Button
            onClick={() => void handleCreate()}
            disabled={isSaving || !name}
            className="self-start"
          >
            {isSaving ? 'Saving…' : 'Save mapping'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
