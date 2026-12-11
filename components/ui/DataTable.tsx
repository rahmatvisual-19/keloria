"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { QueryErrorState } from "./QueryErrorState";
import { TableSkeleton } from "./Skeleton";

export interface ColumnDef<T> {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  rowKey: (row: T) => string | number;
  searchPlaceholder?: string;
  searchKeys?: (row: T) => string;
  filters?: React.ReactNode;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  loading?: boolean;
  error?: string | boolean | null;
  onRetry?: () => void;
  retrying?: boolean;
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  searchPlaceholder = "Cari data...",
  searchKeys,
  filters,
  pageSize = 10,
  emptyTitle = "Belum ada data",
  emptyDescription = "Data akan muncul di sini setelah ditambahkan.",
  loading = false,
  error = null,
  onRetry,
  retrying = false,
}: DataTableProps<T>) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [jumpInput, setJumpInput] = useState("");

  const filtered = useMemo(() => {
    if (!query.trim() || !searchKeys) return data;
    const q = query.trim().toLowerCase();
    return data.filter((row) => searchKeys(row).toLowerCase().includes(q));
  }, [data, query, searchKeys]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIdx = (currentPage - 1) * pageSize;
  const pagedRows = filtered.slice(startIdx, startIdx + pageSize);

  const applyPageJump = () => {
    const parsed = Number(jumpInput.trim());
    if (!Number.isFinite(parsed) || jumpInput.trim() === "") return;
    const clamped = Math.min(totalPages, Math.max(1, Math.trunc(parsed)));
    setPage(clamped);
    setJumpInput("");
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      {(searchKeys || filters) && (
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          {searchKeys && (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          {filters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
        </div>
      )}

      {loading ? (
        <div className="p-3 sm:p-4">
          <TableSkeleton rows={Math.min(pageSize, 5)} columns={Math.max(columns.length, 3)} />
        </div>
      ) : error ? (
        <div className="p-4 sm:p-6">
          <QueryErrorState
            message={typeof error === "string" ? error : undefined}
            onRetry={onRetry}
            retrying={retrying}
          />
        </div>
      ) : pagedRows.length === 0 ? (
        <div className="p-6">
          <EmptyState title={emptyTitle} description={emptyDescription} />
        </div>
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-600">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-3 py-2.5 whitespace-nowrap sm:px-4 sm:py-3 ${
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left"
                    }`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedRows.map((row) => (
                <tr key={rowKey(row)} className="transition-colors hover:bg-slate-50/70">
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3 py-2.5 text-slate-700 sm:px-4 sm:py-3 ${
                        col.align === "right"
                          ? "text-right tabular-nums"
                          : col.align === "center"
                            ? "text-center"
                            : "text-left"
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && (
        <div className="flex flex-col items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-600 sm:flex-row">
          <span>
            Menampilkan {filtered.length === 0 ? 0 : startIdx + 1}–
            {Math.min(startIdx + pageSize, filtered.length)} dari {filtered.length} data
          </span>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              aria-label="Halaman sebelumnya"
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 font-medium tabular-nums">
              Hal {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              aria-label="Halaman berikutnya"
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <div className="ml-1 flex items-center gap-1 border-l border-slate-200 pl-2">
              <span className="text-[11px] text-slate-500">Ke hal</span>
              <input
                type="number"
                min={1}
                max={totalPages}
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyPageJump();
                  }
                }}
                placeholder={String(currentPage)}
                disabled={totalPages <= 1}
                aria-label="Nomor halaman tujuan"
                className="w-12 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-center text-xs text-slate-800 tabular-nums disabled:bg-slate-100 disabled:text-slate-400"
              />
              <button
                type="button"
                onClick={applyPageJump}
                disabled={totalPages <= 1 || jumpInput.trim() === ""}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Go
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
