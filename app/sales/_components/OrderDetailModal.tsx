"use client";

import React from "react";
import { Loader2, X } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useOrderDetailQuery } from "@/lib/api/sales";
import { formatDateTime, formatRupiah } from "@/lib/client/format";
import { formatChannelLabel } from "./utils";

interface OrderDetailModalProps {
  orderId: number | null;
  onClose: () => void;
}

export function OrderDetailModal({ orderId, onClose }: OrderDetailModalProps) {
  const orderDetailQuery = useOrderDetailQuery(orderId);
  const orderDetail = orderDetailQuery.data;

  if (orderId === null) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        {orderDetailQuery.isLoading || !orderDetail ? (
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-800" />
            <p className="mt-2 text-xs text-slate-500">Memuat detail pesanan...</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Tutup
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{orderDetail.order_number}</h2>
                  <StatusBadge status={orderDetail.order_status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {orderDetail.customer.customer_name} •{" "}
                  {formatChannelLabel(orderDetail.order_channel)} (
                  {orderDetail.payment_scheme === "DP_50" ? "DP 50%" : "Bayar Penuh"}) • Dibuat oleh{" "}
                  {orderDetail.creator.full_name}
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

            <div className="mt-4 grid gap-4 text-xs sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="font-semibold text-slate-700">Penerima &amp; Alamat</p>
                <p className="mt-1 font-medium text-slate-900">{orderDetail.recipient_name}</p>
                <p className="text-slate-600">{orderDetail.recipient_phone}</p>
                <p className="mt-0.5 text-slate-600">{orderDetail.shipping_address}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="font-semibold text-slate-700">Logistik &amp; Dokumen</p>
                <p className="mt-1 text-slate-600">
                  No. Karantina: <strong>{orderDetail.quarantine_doc_number ?? "-"}</strong>
                </p>
                <p className="text-slate-600">
                  Ongkir: <strong>{formatRupiah(orderDetail.shipping_cost)}</strong>
                </p>
                <p className="text-slate-600">
                  No. Resi: <strong>{orderDetail.tracking_number ?? "-"}</strong>
                </p>
              </div>
            </div>

            <h3 className="mt-5 text-sm font-bold text-slate-900">Rincian Item</h3>
            <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Produk</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Harga Snapshot</th>
                    <th className="px-3 py-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orderDetail.items.map((item) => (
                    <tr key={item.order_item_id}>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {item.product.product_name}
                        {item.product.variant_size ? ` (${item.product.variant_size})` : ""}
                        <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                          {item.product.sku_code}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{item.qty}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatRupiah(item.unit_price_snapshot)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatRupiah(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Invoice Terkait</h3>
                <div className="mt-2 space-y-2">
                  {orderDetail.invoices.length === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada invoice.</p>
                  ) : (
                    orderDetail.invoices.map((inv) => (
                      <div
                        key={inv.invoice_id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{inv.invoice_number}</p>
                          <p className="text-slate-500">
                            {inv.invoice_type} • {formatRupiah(inv.total_billed)}
                          </p>
                        </div>
                        <StatusBadge status={inv.payment_status} />
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">PO Supplier Terkait</h3>
                <div className="mt-2 space-y-2">
                  {orderDetail.purchase_orders.length === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada PO supplier.</p>
                  ) : (
                    orderDetail.purchase_orders.map((po) => (
                      <div
                        key={po.po_id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{po.po_number}</p>
                          <p className="text-slate-500">{po.supplier.supplier_name}</p>
                        </div>
                        <StatusBadge status={po.po_status} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <h3 className="mt-5 text-sm font-bold text-slate-900">Timeline Status</h3>
            <div className="mt-2 space-y-2 border-l-2 border-emerald-200 pl-4">
              {orderDetail.status_logs.map((log) => (
                <div key={log.log_id} className="text-xs">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={log.to_status} />
                    <span className="text-slate-500">{formatDateTime(log.changed_at)}</span>
                  </div>
                  {log.note && <p className="mt-1 text-slate-700">{log.note}</p>}
                  <p className="text-[11px] text-slate-500">Oleh: {log.actor.full_name}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
