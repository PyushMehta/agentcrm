'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Company, CreateCompanyInput } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { getCompany, updateCompany, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import {
  CompanyForm,
  type CompanyFormValues,
} from '@/components/companies/company-form';

function toFormValues(company: Company): Partial<CompanyFormValues> {
  return {
    name: company.name,
    legalName: company.legalName ?? '',
    website: company.website ?? '',
    domain: company.domain ?? '',
    email: company.email ?? '',
    phone: company.phone ?? '',
    industry: company.industry ?? '',
    employeeCount: company.employeeCount?.toString() ?? '',
    annualRevenue: company.annualRevenue ?? '',
    description: company.description ?? '',
    linkedin: company.linkedin ?? '',
    twitter: company.twitter ?? '',
    addressLine1: company.addressLine1 ?? '',
    addressLine2: company.addressLine2 ?? '',
    city: company.city ?? '',
    state: company.state ?? '',
    country: company.country ?? '',
    postalCode: company.postalCode ?? '',
    timezone: company.timezone ?? '',
    notes: company.notes ?? '',
    tags: company.tags.join(', '),
    customFields: company.customFields ?? {},
  };
}

export default function EditCompanyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { session } = useAuth();
  const router = useRouter();
  const [company, setCompany] = useState<Company | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    getCompany(session.accessToken, id)
      .then(setCompany)
      .catch((err) =>
        setError(
          err instanceof ApiError ? err.message : 'Failed to load company.',
        ),
      );
  }, [session, id]);

  async function handleSubmit(input: CreateCompanyInput) {
    if (!session) return;
    await updateCompany(session.accessToken, id, input);
    router.push(`/companies/${id}`);
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">Edit company</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {company && session && (
          <CompanyForm
            accessToken={session.accessToken}
            initialValues={toFormValues(company)}
            onSubmit={handleSubmit}
            submitLabel="Save changes"
          />
        )}
      </div>
    </AppShell>
  );
}
