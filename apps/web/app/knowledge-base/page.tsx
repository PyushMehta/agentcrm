'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Upload } from 'lucide-react';
import type { DocumentStatus, DocumentSummary } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listDocuments,
  uploadDocument,
  deleteDocument,
  reindexDocument,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { DataTable, type DataTableColumn } from '@/components/data-table';
import { PaginationControls } from '@/components/pagination-controls';
import { AiRagPanel } from '@/components/rag/ai-rag-panel';

const LIMIT = 10;

const STATUS_BADGE: Record<
  DocumentStatus,
  { label: string; className?: string }
> = {
  PENDING: { label: 'Pending' },
  PROCESSING: { label: 'Processing' },
  READY: {
    label: 'Ready',
    className: 'border-emerald-500/50 text-emerald-700 dark:text-emerald-400',
  },
  FAILED: {
    label: 'Failed',
    className: 'border-destructive/50 text-destructive',
  },
};

function formatBytes(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

export default function KnowledgeBasePage() {
  const { session } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [meta, setMeta] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function run(accessToken: string) {
      setIsLoading(true);
      setError(null);
      try {
        const result = await listDocuments(accessToken, {
          page,
          limit: LIMIT,
          search: search || undefined,
        });
        if (cancelled) return;
        setDocuments(result.data);
        setMeta(result.meta);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : 'Failed to load documents.',
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session, page, search, reloadToken]);

  async function handleFileSelected(file: File) {
    if (!session) return;
    setIsUploading(true);
    setError(null);
    try {
      await uploadDocument(session.accessToken, file);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to upload document.',
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleReindex(id: string) {
    if (!session) return;
    setError(null);
    try {
      await reindexDocument(session.accessToken, id);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to reindex document.',
      );
    }
  }

  async function handleDelete(id: string) {
    if (
      !session ||
      !confirm('Delete this document? Its chunks will no longer be searchable.')
    )
      return;
    try {
      await deleteDocument(session.accessToken, id);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete document.',
      );
    }
  }

  const columns: DataTableColumn<DocumentSummary>[] = [
    {
      key: 'title',
      header: 'Title',
      render: (doc) => (
        <Link
          href={`/knowledge-base/${doc.id}`}
          className="font-medium hover:underline"
        >
          {doc.title}
        </Link>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (doc) => (
        <Badge variant="outline" className={STATUS_BADGE[doc.status].className}>
          {STATUS_BADGE[doc.status].label}
        </Badge>
      ),
    },
    { key: 'chunkCount', header: 'Chunks', render: (doc) => doc.chunkCount },
    {
      key: 'fileSizeBytes',
      header: 'Size',
      render: (doc) => formatBytes(doc.fileSizeBytes),
    },
    {
      key: 'uploadedBy',
      header: 'Uploaded by',
      render: (doc) => doc.uploadedBy.name,
    },
    {
      key: 'createdAt',
      header: 'Uploaded',
      render: (doc) => new Date(doc.createdAt).toLocaleDateString(),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (doc) => (
        <div className="flex justify-end gap-3">
          <button
            onClick={(e) => {
              e.stopPropagation();
              void handleReindex(doc.id);
            }}
            className="text-sm hover:underline"
          >
            Reindex
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              void handleDelete(doc.id);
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
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Knowledge Base</h1>
            <p className="text-sm text-muted-foreground">
              Upload documents and ask questions grounded in their content.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.markdown"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileSelected(file);
              }}
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              {isUploading ? 'Uploading…' : 'Upload document'}
            </Button>
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {session && <AiRagPanel accessToken={session.accessToken} />}

        <div className="flex flex-col gap-4">
          <Input
            placeholder="Search title or file name…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-72"
          />

          <DataTable
            columns={columns}
            data={documents}
            getRowKey={(doc) => doc.id}
            isLoading={isLoading}
            emptyMessage="No documents yet. Upload a .txt or .md file to get started."
          />

          <PaginationControls meta={meta} onPageChange={setPage} />
        </div>
      </div>
    </AppShell>
  );
}
