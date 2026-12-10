"use client";

import React from "react";
import { Lock, X } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { FinanceExpenseItem } from "@/lib/api/finance";
import { formatDate, formatRupiah } from "@/lib/client/format";
import { formatExpenseCategoryLabel } from "./utils";

interface ExpenseDetailModalProps {
  expense: FinanceExpenseItem | null;
  onClose: () => void;
}

export function ExpenseDetailModal({ expense, onClose }: ExpenseDetailModalProps) {
  if (!expense) return null;

  const categoryLabel = formatExpenseCategoryLabel(expense.category);
  const isScmReadOnly = expense.category === "Pembelian_Supplier" || expense.po_id !== null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">Detail Catatan Biaya</h2>
              <StatusBadge status={categoryLabel} label={categoryLabel} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Tanggal: {formatDate(expense.expense_date)} • Dicatat oleh {expense.recorder.full_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <p className="text-slate-500">Nominal Pengeluaran</p>
            <p className="mt-0.5 text-lg font-bold text-red-700 tabular-nums">
              {formatRupiah(expense.amount)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="font-semibold text-slate-700">Keterangan</p>
            <p className="mt-1 text-slate-900">{expense.description}</p>
          </div>

          {expense.purchase_order && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <p className="mb-2 font-semibold text-emerald-950">
                Rujukan PO Supplier &amp; Pesanan B2B
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-slate-500">No. PO Supplier</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {expense.purchase_order.po_number}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Supplier</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {expense.purchase_order.supplier.supplier_name}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">No. Order B2B</p>
                  <p className="mt-0.5 font-semibold text-emerald-900">
                    {expense.purchase_order.order.order_number}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Pelanggan B2B</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {expense.purchase_order.order.customer.customer_name}
                  </p>
                </div>
              </div>
            </div>
          )}

          {isScmReadOnly && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>
                Catatan biaya ini bersifat <strong>read-only</strong> karena dibuat otomatis dari
                penerimaan PO Supplier di modul SCM.
              </span>
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
