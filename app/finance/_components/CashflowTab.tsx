"use client";

import React from "react";
import { Clock } from "lucide-react";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { CardGridSkeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useCashflowQuery } from "@/lib/api/finance";
import { formatDate, formatRupiah } from "@/lib/client/format";

export function CashflowTab() {
  const cashflowQuery = useCashflowQuery(true);

  if (cashflowQuery.isLoading) {
    return (
      <div className="space-y-5">
        <CardGridSkeleton count={3} columns={3} />
        <TableSkeleton rows={4} columns={4} />
      </div>
    );
  }

  if (cashflowQuery.isError) {
    return (
      <QueryErrorState
        title="Gagal memuat arus kas & piutang"
        message="Tidak dapat mengambil ringkasan arus kas dan daftar piutang dari server."
        onRetry={() => void cashflowQuery.refetch()}
        retrying={cashflowQuery.isFetching}
      />
    );
  }

  const summary = cashflowQuery.data?.summary;
  const receivables = cashflowQuery.data?.receivables ?? [];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Kas Masuk Terverifikasi</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-800 tabular-nums">
            {formatRupiah(summary?.kas_masuk ?? "0.00")}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">
            Total Kas Keluar (Biaya + Payroll)
          </p>
          <p className="mt-1.5 text-2xl font-bold text-red-700 tabular-nums">
            {formatRupiah(summary?.kas_keluar ?? "0.00")}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Biaya {formatRupiah(summary?.total_expenses ?? "0.00")} + Payroll{" "}
            {formatRupiah(summary?.total_payrolls ?? "0.00")}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Total Piutang Belum Lunas</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
            {formatRupiah(summary?.piutang ?? "0.00")}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">{receivables.length} invoice belum lunas</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="mb-3 text-base font-bold text-slate-900">
          Daftar Piutang Aktif &amp; Umur Tagihan
        </h3>
        {receivables.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            Tidak ada piutang belum lunas saat ini.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 text-sm">
            {receivables.map((item) => (
              <div
                key={item.invoice_id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {item.invoice_number} — {item.customer_name}
                  </p>
                  <p className="text-xs text-slate-500">
                    Order: {item.order_number} • Terbit {formatDate(item.issued_date)} • Jenis:{" "}
                    {item.invoice_type}
                  </p>
                </div>
                <div className="flex items-center gap-3 sm:text-right">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.aging_days >= 14
                        ? "bg-red-50 text-red-700"
                        : item.aging_days >= 7
                          ? "bg-amber-50 text-amber-800"
                          : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    <Clock className="h-3 w-3" />
                    {item.aging_days} hari
                  </span>
                  <div>
                    <p className="font-bold text-amber-800 tabular-nums">
                      {formatRupiah(item.remaining_amount)}
                    </p>
                    <StatusBadge status={item.payment_status} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
