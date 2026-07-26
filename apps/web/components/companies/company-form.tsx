'use client';

import { useState, type FormEvent } from 'react';
import { COMPANY_INDUSTRIES, type CreateCompanyInput } from '@agentcrm/types';
import { cleanCustomFields } from '@/lib/clean-custom-fields';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

export interface CompanyFormValues {
  name: string;
  legalName: string;
  website: string;
  domain: string;
  email: string;
  phone: string;
  industry: string;
  employeeCount: string;
  annualRevenue: string;
  description: string;
  linkedin: string;
  twitter: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  timezone: string;
  notes: string;
  tags: string;
  customFields: Record<string, unknown>;
}

const EMPTY_VALUES: CompanyFormValues = {
  name: '',
  legalName: '',
  website: '',
  domain: '',
  email: '',
  phone: '',
  industry: '',
  employeeCount: '',
  annualRevenue: '',
  description: '',
  linkedin: '',
  twitter: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  country: '',
  postalCode: '',
  timezone: '',
  notes: '',
  tags: '',
  customFields: {},
};

function toCreateInput(values: CompanyFormValues): CreateCompanyInput {
  const optional = (value: string) =>
    value.trim() === '' ? undefined : value.trim();
  const optionalInt = (value: string) =>
    value.trim() === '' ? undefined : Number(value);
  return {
    name: values.name.trim(),
    legalName: optional(values.legalName),
    website: optional(values.website),
    domain: optional(values.domain),
    email: optional(values.email),
    phone: optional(values.phone),
    industry:
      (optional(values.industry) as CreateCompanyInput['industry']) ??
      undefined,
    employeeCount: optionalInt(values.employeeCount),
    annualRevenue: optionalInt(values.annualRevenue),
    description: optional(values.description),
    linkedin: optional(values.linkedin),
    twitter: optional(values.twitter),
    addressLine1: optional(values.addressLine1),
    addressLine2: optional(values.addressLine2),
    city: optional(values.city),
    state: optional(values.state),
    country: optional(values.country),
    postalCode: optional(values.postalCode),
    timezone: optional(values.timezone),
    notes: optional(values.notes),
    tags: values.tags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
    customFields: cleanCustomFields(values.customFields),
  };
}

export function CompanyForm({
  accessToken,
  initialValues,
  onSubmit,
  submitLabel,
}: {
  accessToken: string;
  initialValues?: Partial<CompanyFormValues>;
  onSubmit: (input: CreateCompanyInput) => Promise<void>;
  submitLabel: string;
}) {
  const [values, setValues] = useState<CompanyFormValues>({
    ...EMPTY_VALUES,
    ...initialValues,
  });
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function set<K extends keyof CompanyFormValues>(
    key: K,
    value: CompanyFormValues[K],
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
    <form onSubmit={handleSubmit} className="flex max-w-3xl flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Company</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name *" htmlFor="name">
            <Input
              id="name"
              required
              value={values.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </Field>
          <Field label="Legal name" htmlFor="legalName">
            <Input
              id="legalName"
              value={values.legalName}
              onChange={(e) => set('legalName', e.target.value)}
            />
          </Field>
          <Field label="Industry" htmlFor="industry">
            <Select
              items={Object.fromEntries(COMPANY_INDUSTRIES.map((i) => [i, i]))}
              value={values.industry}
              onValueChange={(v) => set('industry', v ?? '')}
            >
              <SelectTrigger id="industry" className="w-full">
                <SelectValue placeholder="Select an industry" />
              </SelectTrigger>
              <SelectContent>
                {COMPANY_INDUSTRIES.map((industry) => (
                  <SelectItem key={industry} value={industry}>
                    {industry}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Employee count" htmlFor="employeeCount">
            <Input
              id="employeeCount"
              type="number"
              min={0}
              value={values.employeeCount}
              onChange={(e) => set('employeeCount', e.target.value)}
            />
          </Field>
          <Field label="Annual revenue (USD)" htmlFor="annualRevenue">
            <Input
              id="annualRevenue"
              type="number"
              min={0}
              value={values.annualRevenue}
              onChange={(e) => set('annualRevenue', e.target.value)}
            />
          </Field>
          <Field label="Tags (comma-separated)" htmlFor="tags">
            <Input
              id="tags"
              value={values.tags}
              onChange={(e) => set('tags', e.target.value)}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Contact &amp; web presence
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Website" htmlFor="website">
            <Input
              id="website"
              value={values.website}
              onChange={(e) => set('website', e.target.value)}
            />
          </Field>
          <Field label="Domain" htmlFor="domain">
            <Input
              id="domain"
              placeholder="example.com"
              value={values.domain}
              onChange={(e) => set('domain', e.target.value)}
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
          <Field label="LinkedIn" htmlFor="linkedin">
            <Input
              id="linkedin"
              value={values.linkedin}
              onChange={(e) => set('linkedin', e.target.value)}
            />
          </Field>
          <Field label="Twitter / X" htmlFor="twitter">
            <Input
              id="twitter"
              value={values.twitter}
              onChange={(e) => set('twitter', e.target.value)}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Address</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Address line 1" htmlFor="addressLine1" full>
            <Input
              id="addressLine1"
              value={values.addressLine1}
              onChange={(e) => set('addressLine1', e.target.value)}
            />
          </Field>
          <Field label="Address line 2" htmlFor="addressLine2" full>
            <Input
              id="addressLine2"
              value={values.addressLine2}
              onChange={(e) => set('addressLine2', e.target.value)}
            />
          </Field>
          <Field label="City" htmlFor="city">
            <Input
              id="city"
              value={values.city}
              onChange={(e) => set('city', e.target.value)}
            />
          </Field>
          <Field label="State / Province" htmlFor="state">
            <Input
              id="state"
              value={values.state}
              onChange={(e) => set('state', e.target.value)}
            />
          </Field>
          <Field label="Country" htmlFor="country">
            <Input
              id="country"
              placeholder="US"
              value={values.country}
              onChange={(e) => set('country', e.target.value)}
            />
          </Field>
          <Field label="Postal code" htmlFor="postalCode">
            <Input
              id="postalCode"
              value={values.postalCode}
              onChange={(e) => set('postalCode', e.target.value)}
            />
          </Field>
          <Field label="Timezone" htmlFor="timezone">
            <Input
              id="timezone"
              value={values.timezone}
              onChange={(e) => set('timezone', e.target.value)}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Description &amp; notes</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4">
          <Field label="Description" htmlFor="description">
            <Textarea
              id="description"
              rows={3}
              value={values.description}
              onChange={(e) => set('description', e.target.value)}
            />
          </Field>
          <Field label="Internal notes" htmlFor="notes">
            <Textarea
              id="notes"
              rows={3}
              value={values.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          </Field>
        </CardContent>
      </Card>

      <DynamicCustomFields
        accessToken={accessToken}
        entityType="COMPANY"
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
