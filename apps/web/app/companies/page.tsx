'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CompaniesQueryParams, Company } from '@agentcrm/types';
import { COMPANY_INDUSTRIES } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import { listCompanies, deleteCompany, ApiError } from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DataTable, type DataTableColumn } from '@/components/data-table';
import { PaginationControls } from '@/components/pagination-controls';

const LIMIT = 10;
const ALL = '__all__';

export default function CompaniesListPage() {
  const { session } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [meta, setMeta] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('');
  const [sortBy, setSortBy] =
    useState<CompaniesQueryParams['sortBy']>('createdAt');
  const [sortOrder, setSortOrder] =
    useState<CompaniesQueryParams['sortOrder']>('desc');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      setError(null);
      try {
        const result = await listCompanies(accessToken, {
          page,
          limit: LIMIT,
          search: search || undefined,
          industry: (industry || undefined) as CompaniesQueryParams['industry'],
          sortBy,
          sortOrder,
        });
        if (cancelled) return;
        setCompanies(result.data);
        setMeta(result.meta);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : 'Failed to load companies.',
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session, page, search, industry, sortBy, sortOrder, reloadToken]);

  async function handleDelete(id: string) {
    if (!session) return;
    if (
      !confirm(
        'Delete this company? Contacts linked to it will keep their history but lose the link.',
      )
    )
      return;
    try {
      await deleteCompany(session.accessToken, id);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete company.',
      );
    }
  }

  function handleSort(field: string) {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field as NonNullable<CompaniesQueryParams['sortBy']>);
      setSortOrder('asc');
    }
    setPage(1);
  }

  const columns: DataTableColumn<Company>[] = [
    {
      key: 'name',
      header: 'Name',
      sortField: 'name',
      render: (company) => (
        <Link
          href={`/companies/${company.id}`}
          className="font-medium hover:underline"
        >
          {company.name}
        </Link>
      ),
    },
    {
      key: 'domain',
      header: 'Domain',
      render: (company) => (
        <span className="text-muted-foreground">{company.domain ?? '—'}</span>
      ),
    },
    {
      key: 'industry',
      header: 'Industry',
      render: (company) =>
        company.industry ? (
          <Badge variant="secondary">{company.industry}</Badge>
        ) : (
          '—'
        ),
    },
    {
      key: 'employeeCount',
      header: 'Employees',
      sortField: 'employeeCount',
      render: (company) => company.employeeCount ?? '—',
    },
    {
      key: 'contactCount',
      header: 'Contacts',
      render: (company) => company.contactCount,
    },
    {
      key: 'createdAt',
      header: 'Created',
      sortField: 'createdAt',
      render: (company) => new Date(company.createdAt).toLocaleDateString(),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (company) => (
        <div className="flex justify-end gap-3">
          <Link
            href={`/companies/${company.id}/edit`}
            className="text-sm hover:underline"
          >
            Edit
          </Link>
          <button
            onClick={(e) => {
              e.stopPropagation();
              void handleDelete(company.id);
            }}
            className="text-sm text-destructive hover:underline"
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <AppShell>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Companies</h1>
            <p className="text-sm text-muted-foreground">
              Organizations your contacts are associated with.
            </p>
          </div>
          <Link href="/companies/new">
            <Button>New company</Button>
          </Link>
        </div>

        <div className="flex flex-wrap gap-3">
          <Input
            placeholder="Search name, domain, email, city…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-72"
          />
          <Select
            items={{
              [ALL]: 'All industries',
              ...Object.fromEntries(COMPANY_INDUSTRIES.map((v) => [v, v])),
            }}
            value={industry || ALL}
            onValueChange={(v) => {
              setIndustry(v === ALL || v === null ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue placeholder="All industries" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All industries</SelectItem>
              {COMPANY_INDUSTRIES.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DataTable
          columns={columns}
          data={companies}
          getRowKey={(company) => company.id}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          isLoading={isLoading}
          emptyMessage="No companies yet. Create one to get started."
        />

        <PaginationControls meta={meta} onPageChange={setPage} />
      </div>
    </AppShell>
  );
}
