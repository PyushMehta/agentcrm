'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type {
  Company,
  Contact,
  CreateDealInput,
  OrganizationMember,
  Pipeline,
} from '@agentcrm/types';
import { DEAL_PRIORITIES } from '@agentcrm/types';
import {
  listCompanies,
  listContacts,
  listOrganizationMembers,
  listPipelines,
} from '@/lib/api-client';
import { cleanCustomFields } from '@/lib/clean-custom-fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DynamicCustomFields } from '@/components/custom-fields/dynamic-custom-fields';

const PRIORITY_LABELS: Record<(typeof DEAL_PRIORITIES)[number], string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

const NONE = '__none__';

export interface DealFormValues {
  pipelineId: string;
  stageId: string;
  companyId: string;
  primaryContactId: string;
  ownerId: string;
  name: string;
  description: string;
  value: string;
  currency: string;
  probability: string;
  expectedCloseDate: string;
  priority: string;
  tags: string;
  customFields: Record<string, unknown>;
}

const EMPTY_VALUES: DealFormValues = {
  pipelineId: '',
  stageId: '',
  companyId: '',
  primaryContactId: '',
  ownerId: '',
  name: '',
  description: '',
  value: '',
  currency: '',
  probability: '',
  expectedCloseDate: '',
  priority: '',
  tags: '',
  customFields: {},
};

function toCreateInput(values: DealFormValues): CreateDealInput {
  const optional = (value: string) =>
    value.trim() === '' ? undefined : value.trim();
  return {
    pipelineId: values.pipelineId,
    stageId: values.stageId,
    companyId: optional(values.companyId),
    primaryContactId: optional(values.primaryContactId),
    ownerId: optional(values.ownerId),
    name: values.name.trim(),
    description: optional(values.description),
    value: values.value.trim() === '' ? undefined : Number(values.value),
    currency: optional(values.currency),
    probability:
      values.probability.trim() === '' ? undefined : Number(values.probability),
    expectedCloseDate: values.expectedCloseDate
      ? new Date(values.expectedCloseDate).toISOString()
      : undefined,
    priority:
      (optional(values.priority) as CreateDealInput['priority']) ?? undefined,
    tags: values.tags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
    customFields: cleanCustomFields(values.customFields),
  };
}

/**
 * Create/Edit Deal form — same controlled-values + submit-mapper pattern
 * as every prior sprint's form. `mode` controls two things: whether
 * Pipeline/Stage pickers render at all, and whether they're included in
 * the submitted payload. They're excluded on `edit` not just for UX but
 * because it's required — `UpdateDealDto` doesn't declare `pipelineId`/
 * `stageId` at all, and the API's global `ValidationPipe` has
 * `forbidNonWhitelisted: true` (see docs/AUTHENTICATION.md-adjacent
 * validation conventions from Sprint 1), so sending them on
 * `PATCH /deals/:id` would be a 400, not a silently-ignored no-op.
 */
export function DealForm({
  accessToken,
  mode,
  initialValues,
  onSubmit,
  submitLabel,
}: {
  accessToken: string;
  mode: 'create' | 'edit';
  initialValues?: Partial<DealFormValues>;
  onSubmit: (input: CreateDealInput) => Promise<void>;
  submitLabel: string;
}) {
  const [values, setValues] = useState<DealFormValues>({
    ...EMPTY_VALUES,
    ...initialValues,
  });
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listPipelines(accessToken, { limit: 100 }),
      listCompanies(accessToken, {
        limit: 100,
        sortBy: 'name',
        sortOrder: 'asc',
      }),
      listContacts(accessToken, {
        limit: 100,
        sortBy: 'firstName',
        sortOrder: 'asc',
      }),
      listOrganizationMembers(accessToken),
    ])
      .then(
        ([pipelinesResult, companiesResult, contactsResult, membersResult]) => {
          if (cancelled) return;
          setPipelines(pipelinesResult.data);
          setCompanies(companiesResult.data);
          setContacts(contactsResult.data);
          setMembers(membersResult);
        },
      )
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  const selectedPipeline = pipelines.find((p) => p.id === values.pipelineId);

  function set<K extends keyof DealFormValues>(
    key: K,
    value: DealFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const input = toCreateInput(values);
      if (mode === 'edit') {
        // See class comment — pipelineId/stageId must never reach
        // PATCH /deals/:id.
        delete (input as Partial<CreateDealInput>).pipelineId;
        delete (input as Partial<CreateDealInput>).stageId;
      }
      await onSubmit(input);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-2xl flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Deal name *" htmlFor="name" full>
          <Input
            id="name"
            required
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
          />
        </Field>

        {mode === 'create' && (
          <>
            <Field label="Pipeline *" htmlFor="pipelineId">
              <Select
                items={Object.fromEntries(pipelines.map((p) => [p.id, p.name]))}
                value={values.pipelineId}
                onValueChange={(v) => {
                  set('pipelineId', v ?? '');
                  set('stageId', '');
                }}
              >
                <SelectTrigger id="pipelineId" className="w-full">
                  <SelectValue placeholder="Select a pipeline" />
                </SelectTrigger>
                <SelectContent>
                  {pipelines.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Stage *" htmlFor="stageId">
              <Select
                items={Object.fromEntries(
                  (selectedPipeline?.stages ?? []).map((s) => [s.id, s.name]),
                )}
                value={values.stageId}
                onValueChange={(v) => set('stageId', v ?? '')}
              >
                <SelectTrigger
                  id="stageId"
                  className="w-full"
                  disabled={!selectedPipeline}
                >
                  <SelectValue placeholder="Select a stage" />
                </SelectTrigger>
                <SelectContent>
                  {(selectedPipeline?.stages ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </>
        )}

        <Field label="Company" htmlFor="companyId">
          <Select
            items={{
              [NONE]: 'No company',
              ...Object.fromEntries(companies.map((c) => [c.id, c.name])),
            }}
            value={values.companyId || NONE}
            onValueChange={(v) =>
              set('companyId', v === NONE || v === null ? '' : v)
            }
          >
            <SelectTrigger id="companyId" className="w-full">
              <SelectValue placeholder="No company" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No company</SelectItem>
              {companies.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Primary contact" htmlFor="primaryContactId">
          <Select
            items={{
              [NONE]: 'No contact',
              ...Object.fromEntries(
                contacts.map((c) => [c.id, `${c.firstName} ${c.lastName}`]),
              ),
            }}
            value={values.primaryContactId || NONE}
            onValueChange={(v) =>
              set('primaryContactId', v === NONE || v === null ? '' : v)
            }
          >
            <SelectTrigger id="primaryContactId" className="w-full">
              <SelectValue placeholder="No contact" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No contact</SelectItem>
              {contacts.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.firstName} {c.lastName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Owner" htmlFor="ownerId">
          <Select
            items={{
              [NONE]: 'Me',
              ...Object.fromEntries(members.map((m) => [m.id, m.name])),
            }}
            value={values.ownerId || NONE}
            onValueChange={(v) =>
              set('ownerId', v === NONE || v === null ? '' : v)
            }
          >
            <SelectTrigger id="ownerId" className="w-full">
              <SelectValue placeholder="Me" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Me</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Priority" htmlFor="priority">
          <Select
            items={{
              [NONE]: 'Default (Medium)',
              ...Object.fromEntries(
                DEAL_PRIORITIES.map((p) => [p, PRIORITY_LABELS[p]]),
              ),
            }}
            value={values.priority || NONE}
            onValueChange={(v) =>
              set('priority', v === NONE || v === null ? '' : v)
            }
          >
            <SelectTrigger id="priority" className="w-full">
              <SelectValue placeholder="Default (Medium)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Default (Medium)</SelectItem>
              {DEAL_PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Value" htmlFor="value">
          <Input
            id="value"
            type="number"
            min={0}
            value={values.value}
            onChange={(e) => set('value', e.target.value)}
          />
        </Field>

        <Field label="Currency" htmlFor="currency">
          <Input
            id="currency"
            placeholder="USD"
            maxLength={10}
            value={values.currency}
            onChange={(e) => set('currency', e.target.value)}
          />
        </Field>

        <Field label="Probability (%)" htmlFor="probability">
          <Input
            id="probability"
            type="number"
            min={0}
            max={100}
            value={values.probability}
            onChange={(e) => set('probability', e.target.value)}
          />
        </Field>

        <Field label="Expected close date" htmlFor="expectedCloseDate">
          <Input
            id="expectedCloseDate"
            type="date"
            value={values.expectedCloseDate}
            onChange={(e) => set('expectedCloseDate', e.target.value)}
          />
        </Field>

        <Field label="Tags (comma-separated)" htmlFor="tags">
          <Input
            id="tags"
            value={values.tags}
            onChange={(e) => set('tags', e.target.value)}
          />
        </Field>
      </div>

      <Field label="Description" htmlFor="description">
        <Textarea
          id="description"
          rows={4}
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </Field>

      <DynamicCustomFields
        accessToken={accessToken}
        entityType="DEAL"
        value={values.customFields}
        onChange={(customFields) => set('customFields', customFields)}
      />

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div>
        <Button
          type="submit"
          disabled={isSubmitting || (mode === 'create' && !values.stageId)}
        >
          {isSubmitting ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  children,
  full,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${full ? 'sm:col-span-2' : ''}`}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
