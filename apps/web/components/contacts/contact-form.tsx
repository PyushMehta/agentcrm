'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { Company, CreateContactInput } from '@agentcrm/types';
import { CONTACT_SOURCES, CONTACT_STATUSES } from '@agentcrm/types';
import { listCompanies } from '@/lib/api-client';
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

export interface ContactFormValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  companyId: string;
  jobTitle: string;
  status: string;
  source: string;
  notes: string;
  website: string;
  linkedin: string;
  timezone: string;
  tags: string;
  customFields: Record<string, unknown>;
}

const EMPTY_VALUES: ContactFormValues = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  companyId: '',
  jobTitle: '',
  status: 'LEAD',
  source: '',
  notes: '',
  website: '',
  linkedin: '',
  timezone: '',
  tags: '',
  customFields: {},
};

const NONE = '__none__';

function toCreateInput(values: ContactFormValues): CreateContactInput {
  const optional = (value: string) =>
    value.trim() === '' ? undefined : value.trim();
  return {
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    email: optional(values.email),
    phone: optional(values.phone),
    companyId: optional(values.companyId),
    jobTitle: optional(values.jobTitle),
    status: values.status as CreateContactInput['status'],
    source:
      (optional(values.source) as CreateContactInput['source']) ?? undefined,
    notes: optional(values.notes),
    website: optional(values.website),
    linkedin: optional(values.linkedin),
    timezone: optional(values.timezone),
    tags: values.tags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
    customFields: cleanCustomFields(values.customFields),
  };
}

export function ContactForm({
  accessToken,
  initialValues,
  onSubmit,
  submitLabel,
}: {
  /** Needed to populate the Company picker — see the fetch effect below. */
  accessToken: string;
  initialValues?: Partial<ContactFormValues>;
  onSubmit: (input: CreateContactInput) => Promise<void>;
  submitLabel: string;
}) {
  const [values, setValues] = useState<ContactFormValues>({
    ...EMPTY_VALUES,
    ...initialValues,
  });
  const [companies, setCompanies] = useState<Company[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // A simple, non-paginated fetch — fine at the scale a company picker
    // needs; a searchable combobox is the natural upgrade once an
    // Organization has hundreds of companies (see Sprint 3 report).
    listCompanies(accessToken, { limit: 100, sortBy: 'name', sortOrder: 'asc' })
      .then((result) => {
        if (!cancelled) setCompanies(result.data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  function set<K extends keyof ContactFormValues>(
    key: K,
    value: ContactFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit(toCreateInput(values));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-2xl flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="First name *" htmlFor="firstName">
          <Input
            id="firstName"
            required
            value={values.firstName}
            onChange={(e) => set('firstName', e.target.value)}
          />
        </Field>
        <Field label="Last name *" htmlFor="lastName">
          <Input
            id="lastName"
            required
            value={values.lastName}
            onChange={(e) => set('lastName', e.target.value)}
          />
        </Field>
        <Field label="Email" htmlFor="email">
          <Input
            id="email"
            type="email"
            value={values.email}
            onChange={(e) => set('email', e.target.value)}
          />
        </Field>
        <Field label="Phone" htmlFor="phone">
          <Input
            id="phone"
            value={values.phone}
            onChange={(e) => set('phone', e.target.value)}
          />
        </Field>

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
              {companies.map((company) => (
                <SelectItem key={company.id} value={company.id}>
                  {company.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Job title" htmlFor="jobTitle">
          <Input
            id="jobTitle"
            value={values.jobTitle}
            onChange={(e) => set('jobTitle', e.target.value)}
          />
        </Field>

        <Field label="Status" htmlFor="status">
          <Select
            items={Object.fromEntries(CONTACT_STATUSES.map((s) => [s, s]))}
            value={values.status}
            onValueChange={(v) => set('status', v ?? 'LEAD')}
          >
            <SelectTrigger id="status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONTACT_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {status}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Source" htmlFor="source">
          <Select
            items={{
              [NONE]: 'Unknown',
              ...Object.fromEntries(CONTACT_SOURCES.map((s) => [s, s])),
            }}
            value={values.source || NONE}
            onValueChange={(v) =>
              set('source', v === NONE || v === null ? '' : v)
            }
          >
            <SelectTrigger id="source" className="w-full">
              <SelectValue placeholder="Unknown" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Unknown</SelectItem>
              {CONTACT_SOURCES.map((source) => (
                <SelectItem key={source} value={source}>
                  {source}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Website" htmlFor="website">
          <Input
            id="website"
            value={values.website}
            onChange={(e) => set('website', e.target.value)}
          />
        </Field>
        <Field label="LinkedIn" htmlFor="linkedin">
          <Input
            id="linkedin"
            value={values.linkedin}
            onChange={(e) => set('linkedin', e.target.value)}
          />
        </Field>
        <Field label="Timezone" htmlFor="timezone">
          <Input
            id="timezone"
            value={values.timezone}
            onChange={(e) => set('timezone', e.target.value)}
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

      <Field label="Notes" htmlFor="notes">
        <Textarea
          id="notes"
          rows={4}
          value={values.notes}
          onChange={(e) => set('notes', e.target.value)}
        />
      </Field>

      <DynamicCustomFields
        accessToken={accessToken}
        entityType="CONTACT"
        value={values.customFields}
        onChange={(customFields) => set('customFields', customFields)}
      />

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div>
        <Button type="submit" disabled={isSubmitting}>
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
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
