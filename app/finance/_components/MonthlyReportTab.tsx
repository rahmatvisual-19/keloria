"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, Lock } from "lucide-react";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { CardGridSkeleton } from "@/components/ui/Skeleton";
import { useMonthlyReportQuery } from "@/lib/api/finance";
import { formatDateTime, formatRupiah } from "@/lib/client/format";
import { formatExpenseCategoryLabel, getCurrentMonthWib } from "./utils";

interface MonthlyReportTabProps {
  isManagerOrOwner: boolean;
}

type ReportTrxType = "Kas Masuk" | "Biaya" | "Payroll";

interface ReportTransactionRow {
  id: string;
  date: string;
  created_at: string;
  type: ReportTrxType;
  ref: string;
  description: string;
  amount: number;
}

function toWibDateKey(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getDisplayTimestamp(dateIso: string, createdAtIso: string): string {
  const trxDateKey = toWibDateKey(dateIso);
  const createdDate = new Date(createdAtIso);
  if (Number.isNaN(createdDate.getTime())) return dateIso;
  const wibTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(createdDate);
  return `${trxDateKey}T${wibTime}+07:00`;
}

export function MonthlyReportTab({ isManagerOrOwner }: MonthlyReportTabProps) {
  const [reportMonth, setReportMonth] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");

  const reportQuery = useMonthlyReportQuery(
    reportMonth,
    isManagerOrOwner && Boolean(reportMonth),
  );

  useEffect(() => {
    const id = window.setTimeout(() => {
      setReportMonth((prev) => prev || getCurrentMonthWib());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const transactions = useMemo<ReportTransactionRow[]>(() => {
    const data = reportQuery.data;
    if (!data) return [];
    return [
      ...data.payments.map((p, idx) => ({
        id: `in-${idx}-${p.invoice_number}`,
        date: p.date,
        created_at: p.created_at ?? p.date,
        type: "Kas Masuk" as const,
        ref: p.invoice_number,
        description: `Pembayaran ${p.term_type.replaceAll("_", " ")}`,
        amount: Number(p.amount_paid),
      })),
      ...data.expenses.map((e, idx) => ({
        id: `exp-${idx}-${e.date}`,
        date: e.date,
        created_at: e.created_at ?? e.date,
        type: "Biaya" as const,
        ref: formatExpenseCategoryLabel(e.category),
        description: e.description,
        amount: -Number(e.amount),
      })),
      ...data.payrolls.map((pr, idx) => ({
        id: `pay-${idx}-${pr.date}`,
        date: pr.date,
        created_at: pr.created_at ?? pr.date,
        type: "Payroll" as const,
        ref: pr.payment_type.replaceAll("_", " "),
        description: `${pr.employee_name} — ${pr.payment_type.replaceAll("_", " ")}`,
        amount: -Number(pr.net_amount),
      })),
    ].sort((a, b) => {
      const dateDiff = toWibDateKey(b.date).localeCompare(toWibDateKey(a.date));
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [reportQuery.data]);

  const filteredTransactions = useMemo(() => {
    if (typeFilter === "ALL") return transactions;
    return transactions.filter((t) => t.type === typeFilter);
  }, [transactions, typeFilter]);

  if (!isManagerOrOwner) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-12 text-center">
        <Lock className="h-8 w-8 text-slate-400" />
        <h3 className="mt-3 text-base font-bold text-slate-900">
          Akses Khusus Owner &amp; Manager (403)
        </h3>
        <p className="mt-1 max-w-md text-sm text-slate-600">
          Laporan keuangan bulanan, laba bersih, dan ekspor PDF/Excel hanya dapat diakses oleh Owner
          dan Manager/SDM.
        </p>
      </div>
    );
  }

  const summary = reportQuery.data?.summary;

  const transactionColumns: ColumnDef<ReportTransactionRow>[] = [
    {
      key: "date",
      header: "Tanggal & Waktu",
      render: (trx) => (
        <span className="text-xs whitespace-nowrap text-slate-700 tabular-nums">
          {formatDateTime(getDisplayTimestamp(trx.date, trx.created_at))}
        </span>
      ),
    },
    {
      key: "type",
      header: "Jenis",
      render: (trx) => (
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            trx.type === "Kas Masuk"
              ? "bg-emerald-50 text-emerald-800"
              : trx.type === "Payroll"
                ? "bg-sky-50 text-sky-800"
                : "bg-red-50 text-red-700"
          }`}
        >
          {trx.type}
        </span>
      ),
    },
    {
      key: "ref",
      header: "Referensi",
      render: (trx) => <span className="font-mono text-[11px] text-slate-700">{trx.ref}</span>,
    },
    {
      key: "description",
      header: "Keterangan",
      render: (trx) => <span className="text-xs text-slate-800">{trx.description}</span>,
    },
    {
      key: "amount",
      header: "Nominal",
      align: "right",
      render: (trx) => (
        <span
          className={`font-semibold tabular-nums ${
            trx.amount >= 0 ? "text-emerald-800" : "text-red-700"
          }`}
        >
          {trx.amount >= 0 ? "+" : "-"}
          {formatRupiah(Math.abs(trx.amount))}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Laporan Keuangan Bulanan — Periode {reportMonth}
            </h2>
            <p className="text-xs text-slate-500">
              Rekap otomatis kas masuk, kas keluar (biaya &amp; payroll), piutang, dan laba/rugi
              bersih beserta rincian transaksi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              aria-label="Pilih periode bulan laporan"
              value={reportMonth}
              onChange={(e) => setReportMonth(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
            />
            <a
              href={`/api/v1/reports/financial?month=${encodeURIComponent(reportMonth)}&format=pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh PDF
            </a>
            <a
              href={`/api/v1/reports/financial?month=${encodeURIComponent(reportMonth)}&format=excel`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh Excel (.xlsx)
            </a>
          </div>
        </div>

        {reportQuery.isLoading ? (
          <div className="mt-5">
            <CardGridSkeleton count={4} columns={4} />
          </div>
        ) : reportQuery.isError ? (
          <div className="mt-5">
            <QueryErrorState
              title="Gagal memuat laporan bulanan"
              message="Tidak dapat mengambil rekap laporan keuangan untuk periode ini."
              onRetry={() => void reportQuery.refetch()}
              retrying={reportQuery.isFetching}
            />
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-emerald-50/70 p-4">
              <p className="text-xs text-emerald-900">Kas Masuk ({reportMonth})</p>
              <p className="mt-1 text-xl font-bold text-emerald-950 tabular-nums">
                {formatRupiah(summary?.kas_masuk ?? "0.00")}
              </p>
            </div>
            <div className="rounded-lg bg-red-50/70 p-4">
              <p className="text-xs text-red-900">Kas Keluar ({reportMonth})</p>
              <p className="mt-1 text-xl font-bold text-red-950 tabular-nums">
                {formatRupiah(summary?.kas_keluar ?? "0.00")}
              </p>
              <p className="mt-0.5 text-[11px] text-red-800">
                Biaya {formatRupiah(summary?.total_expenses ?? "0.00")} + Payroll{" "}
                {formatRupiah(summary?.total_payrolls ?? "0.00")}
              </p>
            </div>
            <div className="rounded-lg bg-amber-50/70 p-4">
              <p className="text-xs text-amber-900">Saldo Piutang Berjalan</p>
              <p className="mt-1 text-xl font-bold text-amber-950 tabular-nums">
                {formatRupiah(summary?.piutang ?? "0.00")}
              </p>
            </div>
            <div className="rounded-lg bg-slate-900 p-4 text-white">
              <p className="text-xs text-slate-300">Laba / Rugi Bersih</p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {formatRupiah(summary?.laba_rugi_bersih ?? "0.00")}
              </p>
            </div>
          </div>
        )}
      </div>

      {!reportQuery.isError && (
        <DataTable
          data={filteredTransactions}
          columns={transactionColumns}
          rowKey={(trx) => trx.id}
          loading={reportQuery.isLoading}
          searchPlaceholder="Cari referensi atau keterangan transaksi..."
          searchKeys={(trx) => `${trx.ref} ${trx.description} ${trx.type}`}
          emptyTitle="Belum ada transaksi"
          emptyDescription={`Belum ada transaksi kas masuk, biaya, atau payroll pada periode ${reportMonth}.`}
          filters={
            <select
              aria-label="Filter jenis transaksi laporan"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">Semua Jenis</option>
              <option value="Kas Masuk">Kas Masuk</option>
              <option value="Biaya">Biaya</option>
              <option value="Payroll">Payroll</option>
            </select>
          }
        />
      )}
    </div>
  );
}
