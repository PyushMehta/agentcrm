'use client';

import { useEffect, useState } from 'react';
import type { CustomField, CustomFieldEntityType } from '@agentcrm/types';
import { listActiveCustomFields } from '@/lib/api-client';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const NONE = '__none__';

/**
 * Renders one input per active `CustomField` definition for
 * `entityType`, fetched fresh on mount — the concrete "no code changes"
 * story for Sprint 17: an Admin defines a field via
 * `/admin/settings/custom-fields` and it appears here on the very next
 * page load, with no frontend deploy. A definition an Admin later
 * soft-deletes simply stops being fetched — this component never
 * renders an input for it again, and whatever VALUE the record already
 * has under that name is left untouched in `value` (orphaned, harmless
 * — see README.md "Custom Fields").
 *
 * Renders nothing at all when the Organization has no active
 * definitions for this entity type, so a fresh install (no custom
 * fields defined yet) shows no empty "Custom fields" section.
 */
export function DynamicCustomFields({
  accessToken,
  entityType,
  value,
  onChange,
}: {
  accessToken: string;
  entityType: CustomFieldEntityType;
  value: Record<string, unknown>;
  onChange: (value: Record<string, unknown>) => void;
}) {
  const [fields, setFields] = useState<CustomField[]>([]);

  useEffect(() => {
    let cancelled = false;
    listActiveCustomFields(accessToken, entityType)
      .then((result) => {
        if (!cancelled) setFields(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [accessToken, entityType]);

  if (fields.length === 0) return null;

  function setField(name: string, fieldValue: unknown) {
    onChange({ ...value, [name]: fieldValue });
  }

  return (
    <div className="flex flex-col gap-4 border-t pt-4">
      <p className="text-sm font-medium text-muted-foreground">Custom fields</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <CustomFieldInput
            key={field.id}
            field={field}
            value={value[field.name]}
            onChange={(v) => setField(field.name, v)}
          />
        ))}
      </div>
    </div>
  );
}

function CustomFieldInput({
  field,
  value,
  onChange,
}: {
  field: CustomField;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const htmlId = `custom-field-${field.name}`;
  const label = `${field.label}${field.required ? ' *' : ''}`;

  if (field.type === 'CHECKBOX') {
    return (
      <div className="flex items-center gap-2 pt-6">
        <Switch
          id={htmlId}
          checked={Boolean(value)}
          onCheckedChange={onChange}
        />
        <Label htmlFor={htmlId}>{label}</Label>
      </div>
    );
  }

  if (field.type === 'SELECT') {
    const options = field.constraints.options ?? [];
    return (
      <Field label={label} htmlFor={htmlId} helpText={field.helpText}>
        <Select
          items={{
            [NONE]: '—',
            ...Object.fromEntries(options.map((option) => [option, option])),
          }}
          value={(value as string) || NONE}
          onValueChange={(v) =>
            onChange(v === NONE || v === null ? undefined : v)
          }
        >
          <SelectTrigger id={htmlId} className="w-full">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>—</SelectItem>
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    );
  }

  const inputType =
    field.type === 'NUMBER'
      ? 'number'
      : field.type === 'DATE'
        ? 'date'
        : field.type === 'EMAIL'
          ? 'email'
          : field.type === 'URL'
            ? 'url'
            : 'text';

  // A DATE value round-trips from the API as a full ISO 8601 string
  // (see CustomFieldValidator's Zod schema — `.transform(d =>
  // d.toISOString())`); a native `<input type="date">` needs exactly
  // "YYYY-MM-DD" or it silently renders blank.
  const inputValue =
    field.type === 'DATE' && typeof value === 'string'
      ? value.slice(0, 10)
      : (value ?? '');

  return (
    <Field label={label} htmlFor={htmlId} helpText={field.helpText}>
      <Input
        id={htmlId}
        type={inputType}
        maxLength={field.constraints.maxLength}
        value={String(inputValue)}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

function Field({
  label,
  htmlFor,
  helpText,
  children,
}: {
  label: string;
  htmlFor: string;
  helpText: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {helpText && <p className="text-xs text-muted-foreground">{helpText}</p>}
    </div>
  );
}
