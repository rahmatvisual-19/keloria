"use client";

import React, { useMemo } from "react";
import { Lock } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { CardGridSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { useSalesDashboardQuery } from "@/lib/api/sales";
import { formatRupiah } from "@/lib/client/format";

interface SalesDashboardTabProps {
  isOwner: boolean;
}

export function SalesDashboardTab({ isOwner }: SalesDashboardTabProps) {
  const dashboardQuery = useSalesDashboardQuery(6, isOwner);

  const chartData = useMemo(
    () =>
      (dashboardQuery.data?.monthly_series ?? []).map((row) => ({
        month: row.month,
        b2b_omzet: Number(row.b2b_omzet),
        b2c_omzet: Number(row.b2c_omzet),
      })),
    [dashboardQuery.data],
  );

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-12 text-center">
        <Lock className="h-8 w-8 text-slate-400" />
        <h3 className="mt-3 text-base font-bold text-slate-900">Akses Khusus Owner (403)</h3>
        <p className="mt-1 max-w-md text-sm text-slate-600">
          Dasbor perbandingan omzet B2B vs B2C hanya dapat diakses oleh Owner sesuai kebijakan RBAC
          UMKM Keloria.
        </p>
      </div>
    );
  }

  if (dashboardQuery.isLoading) {
    return (
      <div className="space-y-5">
        <CardGridSkeleton count={4} columns={4} />
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <Skeleton className="mb-4 h-5 w-56" />
          <Skeleton className="h-64 w-full sm:h-80" />
        </div>
      </div>
    );
  }

  if (dashboardQuery.isError) {
    return (
      <QueryErrorState
        title="Gagal memuat dasbor penjualan"
        message="Tidak dapat mengambil ringkasan omzet B2B vs B2C dari server."
        onRetry={() => void dashboardQuery.refetch()}
        retrying={dashboardQuery.isFetching}
      />
    );
  }

  const summary = dashboardQuery.data?.summary;
  const periodMonths = dashboardQuery.data?.period_months ?? 6;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Omzet B2B ({periodMonths} Bulan)</p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
            {formatRupiah(summary?.b2b_omzet ?? "0.00")}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Omzet B2C ({periodMonths} Bulan)</p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
            {formatRupiah(summary?.b2c_omzet ?? "0.00")}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Total Transaksi B2B / B2C</p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
            {summary?.b2b_transactions ?? 0} PO / {summary?.b2c_transactions ?? 0} Online
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Rasio Kontribusi B2C</p>
          <p className="mt-1.5 text-xl font-bold text-emerald-800 tabular-nums">
            {(summary?.b2c_revenue_ratio_percent ?? 0).toFixed(1).replace(".", ",")}%
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <h3 className="mb-4 text-base font-bold text-slate-900">
          Grafik Omzet Bulanan B2B vs B2C
        </h3>
        {chartData.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-500">
            Belum ada transaksi penjualan pada {periodMonths} bulan terakhir untuk ditampilkan di
            grafik.
          </p>
        ) : (
          <div className="h-64 w-full sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" />
                <YAxis tickFormatter={(v) => `${Math.round(Number(v) / 1_000_000)}jt`} />
                <Tooltip formatter={(val) => formatRupiah(Number(val))} />
                <Legend />
                <Bar
                  dataKey="b2b_omzet"
                  name="B2B (PO Besar)"
                  fill="#14532d"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="b2c_omzet"
                  name="B2C (Ritel Online)"
                  fill="#0d9488"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
