'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type {
  Company,
  Contact,
  CreateActivityInput,
  Deal,
  OrganizationMember,
} from '@agentcrm/types';
import {
  ACTIVITY_STATUSES,
  ACTIVITY_TYPES,
  ACTIVITY_VISIBILITIES,
} from '@agentcrm/types';
import {
  listCompanies,
  listContacts,
  listDeals,
  listOrganizationMembers,
} from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { badgeVariants } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const TYPE_LABELS: Record<(typeof ACTIVITY_TYPES)[number], string> = {
  NOTE: 'Note',
  MEETING: 'Meeting',
  CALL: 'Call',
  EMAIL: 'Email',
  TASK: 'Task',
  SYSTEM_EVENT: 'System event',
};

const STATUS_LABELS: Record<(typeof ACTIVITY_STATUSES)[number], string> = {
  DRAFT: 'Draft',
  OPEN: 'Open',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export interface ActivityFormValues {
  contactId: string;
  companyId: string;
  dealId: string;
  title: string;
  content: string;
  type: string;
  status: string;
  visibility: string;
  pinned: boolean;
  occurredAt: string;
  mentionUserIds: string[];
}

const NONE = '__none__';

function toLocalDateTimeInputValue(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const EMPTY_VALUES: ActivityFormValues = {
  contactId: '',
  companyId: '',
  dealId: '',
  title: '',
  content: '',
  type: 'NOTE',
  status: '',
  visibility: '',
  pinned: false,
  occurredAt: toLocalDateTimeInputValue(),
  mentionUserIds: [],
};

function toCreateInput(values: ActivityFormValues): CreateActivityInput {
  const optional = (value: string) =>
    value.trim() === '' ? undefined : value.trim();
  return {
    contactId: optional(values.contactId),
    companyId: optional(values.companyId),
    dealId: optional(values.dealId),
    title: values.title.trim(),
    content: optional(values.content),
    type: values.type as CreateActivityInput['type'],
    status:
      (optional(values.status) as CreateActivityInput['status']) ?? undefined,
    visibility:
      (optional(values.visibility) as CreateActivityInput['visibility']) ??
      undefined,
    pinned: values.pinned,
    occurredAt: values.occurredAt
      ? new Date(values.occurredAt).toISOString()
      : undefined,
    mentionUserIds:
      values.mentionUserIds.length > 0 ? values.mentionUserIds : undefined,
  };
}

/**
 * Create/Edit Activity form — same controlled-values + toCreateInput
 * pattern as Sprint 2/3's ContactForm/CompanyForm. Mentions are rendered
 * as toggleable chips rather than a multi-select dropdown: the app's
 * `Select` primitive (see Sprint 3's `items` prop discovery) is
 * single-value only, and an Organization's member list is small enough
 * that a chip row is both simpler to build and easier to scan than a
 * multi-select combobox would be at this scale.
 */
export function ActivityForm({
  accessToken,
  initialValues,
  onSubmit,
  submitLabel,
}: {
  accessToken: string;
  initialValues?: Partial<ActivityFormValues>;
  onSubmit: (input: CreateActivityInput) => Promise<void>;
  submitLabel: string;
}) {
  const [values, setValues] = useState<ActivityFormValues>({
    ...EMPTY_VALUES,
    ...initialValues,
  });
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listContacts(accessToken, {
        limit: 100,
        sortBy: 'firstName',
        sortOrder: 'asc',
      }),
      listCompanies(accessToken, {
        limit: 100,
        sortBy: 'name',
        sortOrder: 'asc',
      }),
      listDeals(accessToken, { limit: 100, sortBy: 'name', sortOrder: 'asc' }),
      listOrganizationMembers(accessToken),
    ])
      .then(([contactsResult, companiesResult, dealsResult, membersResult]) => {
        if (cancelled) return;
        setContacts(contactsResult.data);
        setCompanies(companiesResult.data);
        setDeals(dealsResult.data);
        setMembers(membersResult);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  function set<K extends keyof ActivityFormValues>(
    key: K,
    value: ActivityFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function toggleMention(userId: string) {
    setValues((prev) => ({
      ...prev,
      mentionUserIds: prev.mentionUserIds.includes(userId)
        ? prev.mentionUserIds.filter((id) => id !== userId)
        : [...prev.mentionUserIds, userId],
    }));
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
        <Field label="Title *" htmlFor="title" full>
          <Input
            id="title"
            required
            value={values.title}
            onChange={(e) => set('title', e.target.value)}
          />
        </Field>

        <Field label="Type *" htmlFor="type">
          <Select
            items={Object.fromEntries(
              ACTIVITY_TYPES.map((t) => [t, TYPE_LABELS[t]]),
            )}
            value={values.type}
            onValueChange={(v) => set('type', v ?? 'NOTE')}
          >
            <SelectTrigger id="type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACTIVITY_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Status" htmlFor="status">
          <Select
            items={{
              [NONE]: 'Default',
              ...Object.fromEntries(
                ACTIVITY_STATUSES.map((s) => [s, STATUS_LABELS[s]]),
              ),
            }}
            value={values.status || NONE}
            onValueChange={(v) =>
              set('status', v === NONE || v === null ? '' : v)
            }
          >
            <SelectTrigger id="status" className="w-full">
              <SelectValue placeholder="Default" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Default</SelectItem>
              {ACTIVITY_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Contact" htmlFor="contactId">
          <Select
            items={{
              [NONE]: 'No contact',
              ...Object.fromEntries(
                contacts.map((c) => [c.id, `${c.firstName} ${c.lastName}`]),
              ),
            }}
            value={values.contactId || NONE}
            onValueChange={(v) =>
              set('contactId', v === NONE || v === null ? '' : v)
            }
          >
            <SelectTrigger id="contactId" className="w-full">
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

        <Field label="Deal" htmlFor="dealId">
          <Select
            items={{
              [NONE]: 'No deal',
              ...Object.fromEntries(deals.map((d) => [d.id, d.name])),
            }}
            value={values.dealId || NONE}
            onValueChange={(v) =>
              set('dealId', v === NONE || v === null ? '' : v)
            }
          >
            <SelectTrigger id="dealId" className="w-full">
              <SelectValue placeholder="No deal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No deal</SelectItem>
              {deals.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Occurred at" htmlFor="occurredAt">
          <Input
            id="occurredAt"
            type="datetime-local"
            value={values.occurredAt}
            onChange={(e) => set('occurredAt', e.target.value)}
          />
        </Field>

        <Field label="Visibility" htmlFor="visibility">
          <Select
            items={{
              [NONE]: 'Default (Public)',
              ...Object.fromEntries(
                ACTIVITY_VISIBILITIES.map((v) => [
                  v,
                  v === 'PUBLIC' ? 'Public' : 'Private',
                ]),
              ),
            }}
            value={values.visibility || NONE}
            onValueChange={(v) =>
              set('visibility', v === NONE || v === null ? '' : v)
            }
          >
            <SelectTrigger id="visibility" className="w-full">
              <SelectValue placeholder="Default (Public)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Default (Public)</SelectItem>
              {ACTIVITY_VISIBILITIES.map((v) => (
                <SelectItem key={v} value={v}>
                  {v === 'PUBLIC' ? 'Public' : 'Private'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Pinned" htmlFor="pinned">
          <Button
            type="button"
            id="pinned"
            variant={values.pinned ? 'default' : 'outline'}
            onClick={() => set('pinned', !values.pinned)}
            className="w-fit"
          >
            {values.pinned ? 'Pinned' : 'Not pinned'}
          </Button>
        </Field>
      </div>

      <Field label="Content" htmlFor="content">
        <Textarea
          id="content"
          rows={6}
          placeholder="Markdown supported — **bold**, _italic_, lists, links…"
          value={values.content}
          onChange={(e) => set('content', e.target.value)}
        />
      </Field>

      {members.length > 0 && (
        <Field label="Mentions" htmlFor="mentions">
          <div id="mentions" className="flex flex-wrap gap-1.5">
            {members.map((member) => {
              const active = values.mentionUserIds.includes(member.id);
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => toggleMention(member.id)}
                  className={badgeVariants({
                    variant: active ? 'default' : 'outline',
                  })}
                >
                  {member.name}
                </button>
              );
            })}
          </div>
        </Field>
      )}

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
