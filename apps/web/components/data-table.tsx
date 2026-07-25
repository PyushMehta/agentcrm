'use client';

import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  /** Present only on sortable columns — must match a value the API's
   * `sortBy` query param accepts. */
  sortField?: string;
  render: (item: T) => ReactNode;
  className?: string;
}

/**
 * A single, reusable table shell used by both the Contacts and Companies
 * list pages (see docs' "reuse existing UI patterns wherever possible").
 * Deliberately built on shadcn's own Table primitives rather than a
 * headless table library (TanStack Table was considered — see the Sprint
 * 3 report for why a lighter, hand-built table won out at this point in
 * the build) — sorting is just a controlled prop, no internal state.
 */
export function DataTable<T>({
  columns,
  data,
  getRowKey,
  sortBy,
  sortOrder,
  onSort,
  isLoading,
  emptyMessage = 'Nothing here yet.',
  onRowClick,
}: {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowKey: (item: T) => string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  onSort?: (field: string) => void;
  isLoading?: boolean;
  emptyMessage?: string;
  onRowClick?: (item: T) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((column) => (
              <TableHead key={column.key} className={column.className}>
                {column.sortField && onSort ? (
                  <button
                    type="button"
                    onClick={() => onSort(column.sortField!)}
                    className="inline-flex items-center gap-1 font-medium text-foreground hover:text-foreground/80"
                  >
                    {column.header}
                    <SortIcon
                      active={sortBy === column.sortField}
                      order={sortOrder}
                    />
                  </button>
                ) : (
                  column.header
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((item) => (
            <TableRow
              key={getRowKey(item)}
              className={onRowClick ? 'cursor-pointer' : undefined}
              onClick={onRowClick ? () => onRowClick(item) : undefined}
            >
              {columns.map((column) => (
                <TableCell key={column.key} className={column.className}>
                  {column.render(item)}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {!isLoading && data.length === 0 && (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={columns.length}
                className="py-10 text-center text-muted-foreground"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function SortIcon({
  active,
  order,
}: {
  active: boolean;
  order?: 'asc' | 'desc';
}) {
  if (!active) {
    return <ArrowUpDown className="size-3.5 text-muted-foreground" />;
  }
  return order === 'asc' ? (
    <ArrowUp className="size-3.5" />
  ) : (
    <ArrowDown className="size-3.5" />
  );
}
