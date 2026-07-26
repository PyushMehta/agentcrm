'use client';

import { useState, type FormEvent } from 'react';
import type {
  CreateCustomFieldInput,
  CustomFieldEntityType,
  CustomFieldsCatalog,
  CustomFieldType,
} from '@agentcrm/types';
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

interface FormValues {
  entityType: CustomFieldEntityType;
  name: string;
  label: string;
  description: string;
  type: CustomFieldType;
  required: boolean;
  minLength: string;
  maxLength: string;
  minValue: string;
  maxValue: string;
  options: string;
  defaultValue: string;
  helpText: string;
}

const EMPTY_VALUES: FormValues = {
  entityType: 'CONTACT',
  name: '',
  label: '',
  description: '',
  type: 'TEXT',
  required: false,
  minLength: '',
  maxLength: '',
  minValue: '',
  maxValue: '',
  options: '',
  defaultValue: '',
  helpText: '',
};

function toInput(values: FormValues): CreateCustomFieldInput {
  const optional = (value: string) =>
    value.trim() === '' ? undefined : value.trim();
  const optionalInt = (value: string) =>
    value.trim() === '' ? undefined : Number(value);
  return {
    entityType: values.entityType,
    name: values.name.trim(),
    label: values.label.trim(),
    description: optional(values.description),
    type: values.type,
    required: values.required,
    minLength:
      values.type === 'TEXT' ? optionalInt(values.minLength) : undefined,
    maxLength:
      values.type === 'TEXT' ? optionalInt(values.maxLength) : undefined,
    minValue:
      values.type === 'NUMBER' ? optionalInt(values.minValue) : undefined,
    maxValue:
      values.type === 'NUMBER' ? optionalInt(values.maxValue) : undefined,
    options:
      values.type === 'SELECT'
        ? values.options
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean)
        : undefined,
    defaultValue: optional(values.defaultValue),
    helpText: optional(values.helpText),
  };
}

/**
 * Create-a-custom-field form — the concrete "no code changes" UI the
 * sprint brief describes. Constraint inputs (min/max length, min/max
 * value, options) are shown conditionally per `type`, matching how
 * `apps/api/src/custom-fields/utils/build-zod-schema.util.ts` only ever
 * applies the constraints relevant to that type.
 */
export function CustomFieldForm({
  catalog,
  defaultEntityType,
  onCreated,
}: {
  catalog: CustomFieldsCatalog;
  defaultEntityType?: CustomFieldEntityType;
  onCreated: (input: CreateCustomFieldInput) => Promise<void>;
}) {
  const [values, setValues] = useState<FormValues>({
    ...EMPTY_VALUES,
    entityType: defaultEntityType ?? EMPTY_VALUES.entityType,
  });
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await onCreated(toInput(values));
      setValues({
        ...EMPTY_VALUES,
        entityType: defaultEntityType ?? EMPTY_VALUES.entityType,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Applies to *" htmlFor="entityType">
          <Select
            items={Object.fromEntries(catalog.entityTypes.map((t) => [t, t]))}
            value={values.entityType}
            onValueChange={(v) =>
              set('entityType', (v ?? 'CONTACT') as CustomFieldEntityType)
            }
          >
            <SelectTrigger id="entityType" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {catalog.entityTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Type *" htmlFor="type">
          <Select
            items={Object.fromEntries(catalog.fieldTypes.map((t) => [t, t]))}
            value={values.type}
            onValueChange={(v) => set('type', (v ?? 'TEXT') as CustomFieldType)}
          >
            <SelectTrigger id="type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {catalog.fieldTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          label="Name *"
          htmlFor="name"
          hint="Letters, numbers, underscores only — this is the stored key and cannot be changed later."
        >
          <Input
            id="name"
            required
            placeholder="industryFocus"
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
          />
        </Field>

        <Field label="Label *" htmlFor="label">
          <Input
            id="label"
            required
            placeholder="Industry Focus"
            value={values.label}
            onChange={(e) => set('label', e.target.value)}
          />
        </Field>

        {values.type === 'TEXT' && (
          <>
            <Field label="Min length" htmlFor="minLength">
              <Input
                id="minLength"
                type="number"
                min={0}
                value={values.minLength}
                onChange={(e) => set('minLength', e.target.value)}
              />
            </Field>
            <Field label="Max length" htmlFor="maxLength">
              <Input
                id="maxLength"
                type="number"
                min={1}
                value={values.maxLength}
                onChange={(e) => set('maxLength', e.target.value)}
              />
            </Field>
          </>
        )}

        {values.type === 'NUMBER' && (
          <>
            <Field label="Min value" htmlFor="minValue">
              <Input
                id="minValue"
                type="number"
                value={values.minValue}
                onChange={(e) => set('minValue', e.target.value)}
              />
            </Field>
            <Field label="Max value" htmlFor="maxValue">
              <Input
                id="maxValue"
                type="number"
                value={values.maxValue}
                onChange={(e) => set('maxValue', e.target.value)}
              />
            </Field>
          </>
        )}

        {values.type === 'SELECT' && (
          <Field label="Options (comma-separated) *" htmlFor="options" full>
            <Input
              id="options"
              required
              placeholder="SaaS, Healthcare, Finance"
              value={values.options}
              onChange={(e) => set('options', e.target.value)}
            />
          </Field>
        )}

        <Field label="Default value" htmlFor="defaultValue">
          <Input
            id="defaultValue"
            value={values.defaultValue}
            onChange={(e) => set('defaultValue', e.target.value)}
          />
        </Field>

        <div className="flex items-center gap-2 pt-6">
          <input
            id="required"
            type="checkbox"
            checked={values.required}
            onChange={(e) => set('required', e.target.checked)}
            className="size-4"
          />
          <Label htmlFor="required">Required</Label>
        </div>
      </div>

      <Field label="Description" htmlFor="description">
        <Textarea
          id="description"
          rows={2}
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </Field>

      <Field label="Help text" htmlFor="helpText">
        <Input
          id="helpText"
          value={values.helpText}
          onChange={(e) => set('helpText', e.target.value)}
        />
      </Field>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating…' : 'Create custom field'}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  full,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  full?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${full ? 'sm:col-span-2' : ''}`}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
