'use client';

import { useEffect, useState } from 'react';
import type {
  CustomField,
  DataImportEntityType,
  FieldMappingDict,
  FieldMappingRecord,
  ImportPreviewResult,
  Pipeline,
} from '@agentcrm/types';
import { DATA_IMPORT_ENTITY_TYPES } from '@agentcrm/types';
import {
  previewImport,
  executeImport,
  listFieldMappings,
  listActiveCustomFields,
  listPipelines,
  getPipeline,
  ApiError,
} from '@/lib/api-client';
import { extractFileColumns } from '@/lib/extract-file-columns';
import {
  IMPORT_TARGET_FIELDS,
  importFieldLabel,
} from '@/lib/import-field-catalog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type Step = 1 | 2 | 3 | 4 | 5;
const SKIP = '__skip__';

/**
 * Upload → entity type → field mapping → preview → confirm & execute —
 * the brief's exact 5 steps. `extractFileColumns` reads the file's
 * header row client-side purely to populate the mapping UI's source-
 * column list (see that function's doc comment) — the actual
 * authoritative parse + validation happens entirely server-side on
 * every step that calls the API (preview AND execute both re-parse and
 * re-validate the full file; nothing from step 2's client-side peek is
 * trusted).
 *
 * "Shows progress (0-100 records imported)" from the brief is
 * deliberately NOT a granular progress bar here: execution is one
 * synchronous HTTP request (no streaming, no background worker — see
 * README.md "Import / Export §Scope boundary"), so an indeterminate
 * "Importing…" state is the honest representation, not a fabricated
 * per-record counter with nothing real behind it.
 */
export function ImportWizard({ accessToken }: { accessToken: string }) {
  const [step, setStep] = useState<Step>(1);
  const [file, setFile] = useState<File | null>(null);
  const [entityType, setEntityType] = useState<DataImportEntityType>('CONTACT');
  const [columns, setColumns] = useState<string[]>([]);
  const [mapping, setMapping] = useState<FieldMappingDict>({});
  const [savedMappings, setSavedMappings] = useState<FieldMappingRecord[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [selectedPipeline, setSelectedPipeline] = useState<Pipeline | null>(
    null,
  );
  const [defaultPipelineId, setDefaultPipelineId] = useState('');
  const [defaultStageId, setDefaultStageId] = useState('');
  const [mappingName, setMappingName] = useState('');
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [executeResult, setExecuteResult] = useState<{
    recordCount: number;
    status: string;
  } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listFieldMappings(accessToken, entityType)
      .then(setSavedMappings)
      .catch(() => setSavedMappings([]));
    // Sprint 17 integration: a "customFields.<name>" mapping target per
    // active custom field definition, alongside the built-in fields —
    // see targetFieldOptions below.
    listActiveCustomFields(accessToken, entityType)
      .then(setCustomFields)
      .catch(() => setCustomFields([]));
    if (entityType === 'DEAL') {
      listPipelines(accessToken, { limit: 50 })
        .then((result) => setPipelines(result.data))
        .catch(() => setPipelines([]));
    }
  }, [accessToken, entityType]);

  // Built-in fields + one "customFields.<name>" entry per active custom
  // field definition — `import-executor.util.ts`'s `mapFields` nests
  // any target with this prefix into the row's `customFields` object.
  const targetFieldOptions: Record<string, string> = {
    ...Object.fromEntries(
      IMPORT_TARGET_FIELDS[entityType].map((f) => [f, importFieldLabel(f)]),
    ),
    ...Object.fromEntries(
      customFields.map((cf) => [
        `customFields.${cf.name}`,
        `${cf.label} (custom)`,
      ]),
    ),
  };

  useEffect(() => {
    function run() {
      if (!defaultPipelineId) {
        setSelectedPipeline(null);
        return;
      }
      void getPipeline(accessToken, defaultPipelineId).then(
        setSelectedPipeline,
      );
    }
    run();
  }, [accessToken, defaultPipelineId]);

  async function handleFileSelected(selected: File) {
    setFile(selected);
    setError(null);
    const detected = await extractFileColumns(selected);
    setColumns(detected);
    // Default every detected column to "don't import" — an explicit
    // choice beats a guessed one for a field-mapping UI.
    setMapping(Object.fromEntries(detected.map((c) => [c, ''])));
    setStep(2);
  }

  function applySavedMapping(id: string) {
    const saved = savedMappings.find((m) => m.id === id);
    if (!saved) return;
    setMapping((prev) => ({ ...prev, ...saved.mapping }));
  }

  function dealDefaults() {
    return entityType === 'DEAL' && defaultPipelineId && defaultStageId
      ? { defaultPipelineId, defaultStageId }
      : {};
  }

  async function handlePreview() {
    if (!file) return;
    setIsBusy(true);
    setError(null);
    try {
      const result = await previewImport(accessToken, {
        file,
        entityType,
        fieldMapping: mapping,
        ...dealDefaults(),
      });
      setPreview(result);
      setStep(4);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Preview failed.');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleExecute() {
    if (!file) return;
    setIsBusy(true);
    setError(null);
    try {
      const result = await executeImport(accessToken, {
        file,
        entityType,
        fieldMapping: mapping,
        mappingName: mappingName || undefined,
        ...dealDefaults(),
      });
      setExecuteResult(result);
      setStep(5);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Import failed.');
    } finally {
      setIsBusy(false);
    }
  }

  function reset() {
    setStep(1);
    setFile(null);
    setColumns([]);
    setMapping({});
    setPreview(null);
    setExecuteResult(null);
    setError(null);
    setMappingName('');
    setDefaultPipelineId('');
    setDefaultStageId('');
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Import ({step}/5)</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && <p className="text-sm text-destructive">{error}</p>}

        {step === 1 && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-muted-foreground">
                Entity type
              </label>
              <Select
                items={Object.fromEntries(
                  DATA_IMPORT_ENTITY_TYPES.map((t) => [t, t]),
                )}
                value={entityType}
                onValueChange={(v) =>
                  setEntityType((v ?? 'CONTACT') as DataImportEntityType)
                }
              >
                <SelectTrigger className="w-48">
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
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-muted-foreground">
                CSV or JSON file
              </label>
              <input
                type="file"
                accept=".csv,.json"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  if (selected) void handleFileSelected(selected);
                }}
                className="text-sm"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Map each source column to a CRM field, or leave it as
              &ldquo;Don&rsquo;t import&rdquo;.
            </p>

            {savedMappings.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-muted-foreground">
                  Apply a saved mapping
                </label>
                <Select
                  items={Object.fromEntries(
                    savedMappings.map((m) => [m.id, m.name]),
                  )}
                  value=""
                  onValueChange={(v) => v && applySavedMapping(v)}
                >
                  <SelectTrigger className="w-64">
                    <SelectValue placeholder="Choose a saved mapping…" />
                  </SelectTrigger>
                  <SelectContent>
                    {savedMappings.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex flex-col gap-2">
              {columns.map((column) => (
                <div key={column} className="flex items-center gap-3">
                  <span className="w-48 truncate text-sm font-medium">
                    {column}
                  </span>
                  <span className="text-muted-foreground">→</span>
                  <Select
                    items={{ [SKIP]: "Don't import", ...targetFieldOptions }}
                    value={mapping[column] || SKIP}
                    onValueChange={(v) =>
                      setMapping((prev) => ({
                        ...prev,
                        [column]: v === SKIP || v === null ? '' : v,
                      }))
                    }
                  >
                    <SelectTrigger className="w-56">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SKIP}>Don&rsquo;t import</SelectItem>
                      {Object.entries(targetFieldOptions).map(([f, label]) => (
                        <SelectItem key={f} value={f}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>

            {entityType === 'DEAL' && (
              <div className="flex flex-col gap-3 rounded-md border p-3">
                <p className="text-xs text-muted-foreground">
                  Deals require a Pipeline + Stage. Rows without their own valid
                  pipelineId/stageId use these defaults.
                </p>
                <div className="flex gap-3">
                  <Select
                    items={Object.fromEntries(
                      pipelines.map((p) => [p.id, p.name]),
                    )}
                    value={defaultPipelineId}
                    onValueChange={(v) => {
                      setDefaultPipelineId(v ?? '');
                      setDefaultStageId('');
                    }}
                  >
                    <SelectTrigger className="w-56">
                      <SelectValue placeholder="Default pipeline" />
                    </SelectTrigger>
                    <SelectContent>
                      {pipelines.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    items={Object.fromEntries(
                      (selectedPipeline?.stages ?? []).map((s) => [
                        s.id,
                        s.name,
                      ]),
                    )}
                    value={defaultStageId}
                    onValueChange={(v) => setDefaultStageId(v ?? '')}
                  >
                    <SelectTrigger className="w-56">
                      <SelectValue placeholder="Default stage" />
                    </SelectTrigger>
                    <SelectContent>
                      {(selectedPipeline?.stages ?? []).map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button
                onClick={() => void handlePreview()}
                disabled={
                  isBusy ||
                  (entityType === 'DEAL' &&
                    (!defaultPipelineId || !defaultStageId))
                }
              >
                {isBusy ? 'Validating…' : 'Preview'}
              </Button>
            </div>
          </div>
        )}

        {step === 4 && preview && (
          <div className="flex flex-col gap-4">
            <div className="flex gap-4">
              <Badge variant="secondary">{preview.valid} valid</Badge>
              <Badge variant={preview.invalid > 0 ? 'destructive' : 'outline'}>
                {preview.invalid} invalid
              </Badge>
            </div>

            {preview.errors.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="p-2 text-left">Row</th>
                      <th className="p-2 text-left">Field</th>
                      <th className="p-2 text-left">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.errors.map((e, i) => (
                      <tr key={i} className="border-t">
                        <td className="p-2">{e.rowNumber}</td>
                        <td className="p-2">{e.field}</td>
                        <td className="p-2">{e.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {preview.invalid === 0 && preview.preview.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded-md border p-2 text-xs">
                <pre>
                  {JSON.stringify(preview.preview.slice(0, 5), null, 2)}
                </pre>
              </div>
            )}

            {preview.invalid > 0 ? (
              <p className="text-sm text-destructive">
                Fix the file or mapping and re-preview — an import never
                partially commits.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <label className="text-xs text-muted-foreground">
                  Save this mapping for reuse (optional)
                </label>
                <Input
                  placeholder="e.g. HubSpot"
                  value={mappingName}
                  onChange={(e) => setMappingName(e.target.value)}
                  className="w-64"
                />
              </div>
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button
                onClick={() => void handleExecute()}
                disabled={isBusy || preview.invalid > 0}
              >
                {isBusy ? 'Importing…' : `Confirm & import ${preview.valid}`}
              </Button>
            </div>
          </div>
        )}

        {step === 5 && executeResult && (
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              Imported <strong>{executeResult.recordCount}</strong>{' '}
              {entityType.toLowerCase()}
              {executeResult.recordCount === 1 ? '' : 's'} —{' '}
              {executeResult.status}.
            </p>
            <Button variant="outline" onClick={reset} className="self-start">
              Start another import
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
