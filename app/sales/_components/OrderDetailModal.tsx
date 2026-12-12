"use client";

import React, { useState } from "react";
import { Copy, Loader2, MessageCircle } from "lucide-react";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { WhatsAppPreviewModal } from "@/components/ui/WhatsAppPreviewModal";
import { useOrderDetailQuery } from "@/lib/api/sales";
import {
  ApiWhatsAppPrepareEventType,
  usePrepareWhatsAppMutation,
  useWhatsAppLogsQuery,
  WhatsAppPreparedResult,
} from "@/lib/api/whatsapp";
import { formatDateTime, formatRupiah } from "@/lib/client/format";
import { extractErrorMessage, formatChannelLabel } from "./utils";

interface OrderDetailModalProps {
  orderId: number | null;
  onClose: () => void;
}

export function OrderDetailModal({ orderId, onClose }: OrderDetailModalProps) {
  const { showToast } = useToast();
  const orderDetailQuery = useOrderDetailQuery(orderId);
  const waLogsQuery = useWhatsAppLogsQuery(
    { order_id: orderId ?? undefined, limit: 10 },
    orderId !== null,
  );
  const prepareWaMutation = usePrepareWhatsAppMutation();
  const [waPreview, setWaPreview] = useState<WhatsAppPreparedResult | null>(null);
  const [preparingEvent, setPreparingEvent] = useState<ApiWhatsAppPrepareEventType | null>(null);

  const orderDetail = orderDetailQuery.data;
  const waLogs = waLogsQuery.data ?? [];
  const latestWaLog = waLogs[0] ?? null;

  const handleTriggerWa = async (eventType: ApiWhatsAppPrepareEventType) => {
    if (!orderDetail) return;
    setPreparingEvent(eventType);
    try {
      const prepared = await prepareWaMutation.mutateAsync({
        event_type: eventType,
        order_id: orderDetail.order_id,
      });
      setWaPreview(prepared);
      if (prepared.delivery_status === "SENT") {
        showToast("Pesan WhatsApp terkirim otomatis melalui gateway", "success");
      }
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal menyiapkan pesan WhatsApp."), "error");
    } finally {
      setPreparingEvent(null);
    }
  };

  const copyValue = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label} disalin`, "info", value);
    } catch {
      showToast(`Gagal menyalin ${label}`, "error");
    }
  };

  return (
    <Modal
      open={orderId !== null}
      onClose={onClose}
      size="2xl"
      title={
        orderDetail ? (
          <div className="flex flex-wrap items-center gap-2">
            <span>{orderDetail.order_number}</span>
            <button
              type="button"
              onClick={() => void copyValue("No. Pesanan", orderDetail.order_number)}
              title="Salin nomor pesanan"
              aria-label="Salin nomor pesanan"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
            >
              <Copy className="h-3 w-3" />
              Salin
            </button>
            <StatusBadge status={orderDetail.order_status} />
          </div>
        ) : (
          "Detail Pesanan"
        )
      }
      subtitle={
        orderDetail
          ? `${orderDetail.customer.customer_name} • ${formatChannelLabel(orderDetail.order_channel)} (${orderDetail.payment_scheme === "DP_50" ? "DP 50%" : "Bayar Penuh"}) • Dibuat oleh ${orderDetail.creator.full_name}`
          : undefined
      }
    >
      {orderDetailQuery.isLoading ? (
        <div className="flex flex-col items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-800" />
          <p className="mt-2 text-xs text-slate-500">Memuat detail pesanan...</p>
        </div>
      ) : orderDetailQuery.isError || !orderDetail ? (
        <QueryErrorState
          title="Gagal memuat detail pesanan"
          message="Detail pesanan tidak dapat diambil dari server."
          onRetry={() => void orderDetailQuery.refetch()}
          retrying={orderDetailQuery.isFetching}
        />
      ) : (
        <div className="space-y-5">
          {/* Panel Aksi & Riwayat WhatsApp Bisnis Keloria */}
          <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                <MessageCircle className="h-4 w-4 text-emerald-700" />
                WhatsApp Bisnis Keloria
              </p>
              {latestWaLog ? (
                <p className="text-[11px] text-emerald-900">
                  Terakhir ({latestWaLog.event_type.replaceAll("_", " ")}):{" "}
                  <strong>{formatDateTime(latestWaLog.created_at)}</strong> •{" "}
                  <span className="rounded bg-white px-1.5 py-0.5 font-semibold text-emerald-800">
                    {latestWaLog.delivery_status === "SENT"
                      ? "Terkirim"
                      : latestWaLog.delivery_status === "FAILED"
                        ? "Gagal Gateway"
                        : "Disiapkan"}
                  </span>
                </p>
              ) : (
                <p className="text-[11px] text-emerald-800">
                  Belum ada pesan WA yang dibuat/dikirim untuk pesanan ini.
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <LoadingButton
                type="button"
                size="sm"
                variant="primary"
                icon={<MessageCircle className="h-3.5 w-3.5" />}
                loading={prepareWaMutation.isPending && preparingEvent === "ORDER_CREATED"}
                loadingText="Menyiapkan..."
                disabled={prepareWaMutation.isPending}
                onClick={() => void handleTriggerWa("ORDER_CREATED")}
              >
                Kirim Info Order via WA
              </LoadingButton>
              {orderDetail.tracking_number && (
                <LoadingButton
                  type="button"
                  size="sm"
                  variant="secondary"
                  icon={<MessageCircle className="h-3.5 w-3.5" />}
                  loading={prepareWaMutation.isPending && preparingEvent === "ORDER_SHIPPED"}
                  loadingText="Menyiapkan..."
                  disabled={prepareWaMutation.isPending}
                  onClick={() => void handleTriggerWa("ORDER_SHIPPED")}
                >
                  Kirim WA Resi
                </LoadingButton>
              )}
            </div>
          </div>

          <div className="grid gap-4 text-xs sm:grid-cols-2">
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
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-slate-600">
                <span>
                  No. Resi: <strong>{orderDetail.tracking_number ?? "-"}</strong>
                </span>
                {orderDetail.tracking_number && (
                  <button
                    type="button"
                    onClick={() => void copyValue("No. Resi", orderDetail.tracking_number!)}
                    aria-label="Salin nomor resi"
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                  >
                    <Copy className="h-3 w-3" />
                    Salin Resi
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900">Rincian Item</h3>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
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
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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

          <div>
            <h3 className="text-sm font-bold text-slate-900">Timeline Status</h3>
            <div className="mt-2 space-y-2.5 border-l-2 border-emerald-600/40 pl-4">
              {orderDetail.status_logs.map((log) => (
                <div key={log.log_id} className="text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={log.to_status} />
                    <span className="font-medium text-slate-500">
                      {formatDateTime(log.changed_at)}
                    </span>
                  </div>
                  {log.note && <p className="mt-1 text-slate-700">{log.note}</p>}
                  <p className="text-[11px] text-slate-500">Oleh: {log.actor.full_name}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <WhatsAppPreviewModal
        data={waPreview}
        title={
          waPreview?.event_type === "ORDER_SHIPPED"
            ? "Kirim Nomor Resi via WhatsApp Bisnis"
            : "Kirim Info Pesanan via WhatsApp Bisnis"
        }
        onClose={() => setWaPreview(null)}
      />
    </Modal>
  );
}
