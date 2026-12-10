"use client";

import React from "react";
import { ExternalLink, Lock } from "lucide-react";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { FinanceExpenseItem } from "@/lib/api/finance";
import { formatDate, formatRupiah } from "@/lib/client/format";
import { openProtectedDocument } from "@/lib/client/http";
import { extractErrorMessage, formatExpenseCategoryLabel } from "./utils";

interface ExpenseDetailModalProps {
  expense: FinanceExpenseItem | null;
  onClose: () => void;
}

export function ExpenseDetailModal({ expense, onClose }: ExpenseDetailModalProps) {
  const { showToast } = useToast();
  const categoryLabel = expense ? formatExpenseCategoryLabel(expense.category) : "";
  const isScmReadOnly = Boolean(
    expense && (expense.category === "Pembelian_Supplier" || expense.po_id !== null),
  );

  const handleOpenPoProof = async (poId: number) => {
    try {
      await openProtectedDocument(`/api/v1/finance/purchase-orders/${poId}/proof`);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal membuka bukti pembayaran PO."), "error");
    }
  };

  return (
    <Modal
      open={expense !== null}
      onClose={onClose}
      size="lg"
      title={
        expense ? (
          <div className="flex flex-wrap items-center gap-2">
            <span>Detail Catatan Biaya</span>
            <StatusBadge status={categoryLabel} label={categoryLabel} />
          </div>
        ) : (
          "Detail Catatan Biaya"
        )
      }
      subtitle={
        expense
          ? `Tanggal: ${formatDate(expense.expense_date)} • Dicatat oleh ${expense.recorder.full_name}`
          : undefined
      }
      footer={
        <LoadingButton variant="primary" size="sm" onClick={onClose} className="w-full sm:w-auto">
          Tutup
        </LoadingButton>
      }
    >
      {expense && (
        <div className="space-y-4 text-xs">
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
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="font-semibold text-emerald-950">
                  Rujukan PO Supplier &amp; Pesanan B2B
                </p>
                <button
                  type="button"
                  onClick={() => handleOpenPoProof(expense.purchase_order!.po_id)}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50"
                >
                  <ExternalLink className="h-3 w-3" />
                  Lihat Bukti Bayar
                </button>
              </div>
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
      )}
    </Modal>
  );
}
