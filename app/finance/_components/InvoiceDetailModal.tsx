"use client";

import React from "react";
import { ExternalLink, FileText, X } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { FinanceInvoiceItem } from "@/lib/api/finance";
import { formatDate, formatRupiah } from "@/lib/client/format";
import { openProtectedDocument } from "@/lib/client/http";
import { subtractMoney } from "@/lib/money";
import { extractErrorMessage } from "./utils";

interface InvoiceDetailModalProps {
  invoice: FinanceInvoiceItem | null;
  onClose: () => void;
}

export function InvoiceDetailModal({ invoice, onClose }: InvoiceDetailModalProps) {
  const { showToast } = useToast();

  if (!invoice) return null;

  const isOrderCancelled = invoice.order.order_status === "Dibatalkan";
  const shippingBilled = invoice.shipping_cost_billed ?? "0.00";
  const baseBilled = subtractMoney(invoice.total_billed, shippingBilled);
  const showBreakdown =
    invoice.invoice_type === "PELUNASAN" || Number(shippingBilled) > 0;
  const baseBilledLabel =
    invoice.invoice_type === "PELUNASAN"
      ? "Pelunasan Sisa Pesanan (50%)"
      : invoice.invoice_type === "DP_50"
        ? "Uang Muka Pesanan (DP 50%)"
        : "Subtotal Produk / Pesanan";

  const handleOpenProof = async (paymentId: number) => {
    try {
      await openProtectedDocument(`/api/v1/finance/payments/${paymentId}/proof`);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal membuka bukti pembayaran."), "error");
    }
  };

  const handleDownloadPdf = async () => {
    try {
      await openProtectedDocument(
        `/api/v1/finance/invoices/${invoice.invoice_id}/pdf`,
        `${invoice.invoice_number}.pdf`,
      );
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal mengunduh PDF invoice."), "error");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">{invoice.invoice_number}</h2>
              <StatusBadge status={invoice.payment_status} />
              {isOrderCancelled && <StatusBadge status="Dibatalkan" label="Order Dibatalkan" />}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {invoice.order.customer.customer_name} • Order {invoice.order.order_number} • Terbit{" "}
              {formatDate(invoice.issued_date)}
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

        <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
          <div>
            <p className="text-slate-500">Total Tagihan</p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
              {formatRupiah(invoice.total_billed)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Sudah Dibayar</p>
            <p className="mt-0.5 text-sm font-bold text-emerald-800 tabular-nums">
              {formatRupiah(invoice.amount_paid)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Sisa Tagihan</p>
            <p className="mt-0.5 text-sm font-bold text-amber-800 tabular-nums">
              {isOrderCancelled ? "Rp 0 (Batal)" : formatRupiah(invoice.remaining_amount)}
            </p>
          </div>
        </div>

        {showBreakdown && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
            <p className="mb-2 font-semibold text-slate-700">Rincian Total Tagihan</p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-slate-600">
                <span>{baseBilledLabel}</span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {formatRupiah(baseBilled)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Ongkos Kirim</span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {formatRupiah(shippingBilled)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 font-bold text-slate-900">
                <span>Total Tagihan</span>
                <span className="tabular-nums">{formatRupiah(invoice.total_billed)}</span>
              </div>
            </div>
          </div>
        )}

        <div className="mt-5">
          <h3 className="text-sm font-bold text-slate-900">
            Riwayat Pembayaran ({invoice.payments.length})
          </h3>
          {invoice.payments.length === 0 ? (
            <p className="mt-2 rounded-lg border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
              Belum ada pembayaran terverifikasi untuk invoice ini.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
              {invoice.payments.map((p) => (
                <div key={p.payment_id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">
                      {formatRupiah(p.amount_paid)} • {p.payment_method ?? "Transfer"}
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      Tanggal: {formatDate(p.payment_date)}
                      {p.proof_note ? ` • ${p.proof_note}` : ""}
                    </p>
                  </div>
                  {p.proof_file_path ? (
                    <button
                      type="button"
                      onClick={() => handleOpenProof(p.payment_id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Bukti
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Tanpa file</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5" />
            Unduh PDF Invoice
          </button>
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
