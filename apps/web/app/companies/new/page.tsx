'use client';

import { useRouter } from 'next/navigation';
import type { CreateCompanyInput } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { createCompany } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { CompanyForm } from '@/components/companies/company-form';

export default function NewCompanyPage() {
  const { session } = useAuth();
  const router = useRouter();

  async function handleSubmit(input: CreateCompanyInput) {
    if (!session) return;
    const company = await createCompany(session.accessToken, input);
    router.push(`/companies/${company.id}`);
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">New company</h1>
        {session && (
          <CompanyForm
            accessToken={session.accessToken}
            onSubmit={handleSubmit}
            submitLabel="Create company"
          />
        )}
      </div>
    </AppShell>
  );
}
