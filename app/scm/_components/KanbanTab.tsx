"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Eye, GripVertical, MessageCircle } from "lucide-react";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { KanbanSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { WhatsAppPreviewModal } from "@/components/ui/WhatsAppPreviewModal";
import { ScmOrder, useUpdateOrderStatusMutation } from "@/lib/api/scm";
import { usePrepareWhatsAppMutation, WhatsAppPreparedResult } from "@/lib/api/whatsapp";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/client/format";
import { OrderStatus } from "@/lib/types/domain";
import { getShippedDurationInfo } from "@/modules/scm/rules";
import {
  AdvanceTargetStatus,
  extractErrorMessage,
  getNextAllowedStatus,
} from "./utils";

const KANBAN_COLUMNS: OrderStatus[] = [
  "Produksi",
  "Packing",
  "Karantina",
  "Siap_Kirim",
  "Dikirim",
];

interface KanbanTabProps {
  orders: ScmOrder[];
  isLoading: boolean;
  isError?: boolean;
  isFetching?: boolean;
  onRetry?: () => void;
  canEditScm: boolean;
  onGoToBomPo?: (orderId: number) => void;
}

interface PendingTransition {
  order: ScmOrder;
  targetStatus: AdvanceTargetStatus;
}

export function KanbanTab({
  orders,
  isLoading,
  isError = false,
  isFetching = false,
  onRetry,
  canEditScm,
  onGoToBomPo,
}: KanbanTabProps) {
  const { showToast } = useToast();
  const updateStatusMutation = useUpdateOrderStatusMutation();
  const prepareWaMutation = usePrepareWhatsAppMutation();

  const [advancingOrderId, setAdvancingOrderId] = useState<number | null>(null);
  const [waLoadingOrderId, setWaLoadingOrderId] = useState<number | null>(null);
  const [waPreviewData, setWaPreviewData] = useState<WhatsAppPreparedResult | null>(null);
  const [draggedOrderId, setDraggedOrderId] = useState<number | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<OrderStatus | null>(null);

  const [pendingTransition, setPendingTransition] = useState<PendingTransition | null>(null);
  const [transQuarantineDoc, setTransQuarantineDoc] = useState("");
  const [transShippingCost, setTransShippingCost] = useState("0");
  const [transTrackingNumber, setTransTrackingNumber] = useState("");
  const [transNote, setTransNote] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [detailOrder, setDetailOrder] = useState<ScmOrder | null>(null);
  const [nowDate, setNowDate] = useState<Date | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setNowDate(new Date());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const draggedOrder = useMemo(
    () => (draggedOrderId !== null ? orders.find((o) => o.order_id === draggedOrderId) ?? null : null),
    [draggedOrderId, orders],
  );

  const dpReadyOrders = useMemo(
    () => orders.filter((o) => o.order_status === "DP_Lunas"),
    [orders],
  );
  const completedOrders = useMemo(
    () =>
      orders
        .filter((o) => o.order_status === "Selesai")
        .sort((a, b) => {
          const dateDiff = new Date(b.order_date).getTime() - new Date(a.order_date).getTime();
          return dateDiff !== 0 ? dateDiff : b.order_id - a.order_id;
        }),
    [orders],
  );

  const completedOrderColumns: ColumnDef<ScmOrder>[] = useMemo(
    () => [
      {
        key: "order_number",
        header: "No. Order",
        render: (o) => (
          <div>
            <p className="font-semibold text-slate-900">{o.order_number}</p>
            <p className="text-xs text-slate-500">{formatDate(o.order_date)}</p>
          </div>
        ),
      },
      {
        key: "customer",
        header: "Pelanggan",
        render: (o) => (
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-900">{o.customer.customer_name}</span>
            <StatusBadge status={o.customer.customer_type} />
          </div>
        ),
      },
      {
        key: "items",
        header: "Item Produk",
        render: (o) => (
          <span className="text-xs text-slate-600">
            {o.items.map((i) => `${i.qty}x ${i.sku_code}`).join(", ")}
          </span>
        ),
      },
      {
        key: "logistics",
        header: "Logistik",
        render: (o) => (
          <div className="text-xs text-slate-600">
            <p>Resi: {o.tracking_number ?? "—"}</p>
            {o.quarantine_doc_number && (
              <p className="text-[11px] text-slate-500">Karantina: {o.quarantine_doc_number}</p>
            )}
          </div>
        ),
      },
      {
        key: "total",
        header: "Total",
        align: "right",
        render: (o) => (
          <div className="text-right">
            <p className="font-semibold text-slate-900 tabular-nums">
              {formatRupiah(o.total_amount)}
            </p>
            {Number(o.shipping_cost) > 0 && (
              <p className="text-[11px] text-slate-500 tabular-nums">
                Ongkir: {formatRupiah(o.shipping_cost)}
              </p>
            )}
          </div>
        ),
      },
      {
        key: "status",
        header: "Status",
        render: (o) => <StatusBadge status={o.order_status} />,
      },
      {
        key: "actions",
        header: "Aksi",
        align: "center",
        render: (o) => (
          <button
            type="button"
            onClick={() => setDetailOrder(o)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5" />
            Detail
          </button>
        ),
      },
    ],
    [],
  );

  const executeStatusUpdate = async (
    order: ScmOrder,
    targetStatus: AdvanceTargetStatus,
    extra?: {
      quarantine_doc_number?: string | null;
      shipping_cost?: string;
      tracking_number?: string | null;
      note?: string;
    },
  ) => {
    try {
      const res = await updateStatusMutation.mutateAsync({
        orderId: order.order_id,
        payload: {
          to_status: targetStatus,
          ...(extra?.quarantine_doc_number !== undefined
            ? { quarantine_doc_number: extra.quarantine_doc_number }
            : {}),
          ...(extra?.shipping_cost !== undefined ? { shipping_cost: extra.shipping_cost } : {}),
          ...(extra?.tracking_number !== undefined
            ? { tracking_number: extra.tracking_number }
            : {}),
          ...(extra?.note ? { note: extra.note } : {}),
        },
      });

      const toastDetail = res.settlement_invoice
        ? `Invoice Pelunasan ${res.settlement_invoice.invoice_number} (${formatRupiah(res.settlement_invoice.total_billed)}) terbit otomatis di Finance.`
        : res.wa_notification?.delivery_status === "SENT"
          ? "Notifikasi WhatsApp nomor resi otomatis terkirim ke pelanggan."
          : undefined;

      showToast(
        `${res.order_number} pindah ke ${res.order_status.replaceAll("_", " ")}`,
        "success",
        toastDetail,
      );

      if (targetStatus === "Dikirim" && res.wa_notification?.delivery_status !== "SENT") {
        try {
          const prepared = await prepareWaMutation.mutateAsync({
            event_type: "ORDER_SHIPPED",
            order_id: order.order_id,
          });
          setWaPreviewData(prepared);
        } catch {
          // Jangan blokir transisi jika nomor WA pelanggan belum valid
        }
      }
      return true;
    } catch (err) {
      const msg = extractErrorMessage(err, "Gagal memindahkan status pesanan.");
      showToast("Gagal Memindahkan Status", "error", msg);
      setModalError(msg);
      return false;
    }
  };

  const requestMoveOrderToStatus = (order: ScmOrder, targetStatus: OrderStatus) => {
    if (order.order_status === targetStatus) return;

    const nextStatus = getNextAllowedStatus(order);
    if (!nextStatus) {
      showToast("Tahap Akhir", "info", `${order.order_number} sudah berada di tahap akhir.`);
      return;
    }

    if (targetStatus !== nextStatus) {
      showToast(
        "Transisi Tidak Valid",
        "error",
        `Alur harus berurutan. Dari ${order.order_status.replaceAll("_", " ")} hanya boleh dipindahkan ke ${nextStatus.replaceAll("_", " ")}.`,
      );
      return;
    }

    if (targetStatus === "Produksi" && order.requires_supplier_po) {
      showToast(
        "Pembelian Supplier Diperlukan",
        "error",
        order.has_po
          ? "PO Supplier untuk pesanan ini belum Diterima. Selesaikan pembayaran di Finance & tandai PO Diterima terlebih dahulu."
          : "Pesanan B2B dengan stok 0 harus melakukan pembelian bahan baku di menu Kalkulator BOM & PO Supplier terlebih dahulu.",
      );
      return;
    }

    if (targetStatus === "Dikirim" && !order.settlement_paid) {
      showToast(
        "Pengiriman Diblokir",
        "error",
        "Pelunasan belum terverifikasi. Verifikasi pelunasan di modul Finance terlebih dahulu.",
      );
      return;
    }

    if (
      nextStatus === "Karantina" ||
      nextStatus === "Siap_Kirim" ||
      nextStatus === "Dikirim"
    ) {
      setTransQuarantineDoc(order.quarantine_doc_number ?? "");
      setTransShippingCost(String(Number(order.shipping_cost) || 0));
      setTransTrackingNumber(order.tracking_number ?? "");
      setTransNote("");
      setModalError(null);
      setPendingTransition({ order, targetStatus: nextStatus });
      return;
    }

    void executeStatusUpdate(order, nextStatus);
  };

  const handleConfirmModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTransition) return;
    setModalError(null);

    const ok = await executeStatusUpdate(
      pendingTransition.order,
      pendingTransition.targetStatus,
      {
        quarantine_doc_number:
          pendingTransition.targetStatus === "Karantina"
            ? transQuarantineDoc.trim() || null
            : undefined,
        shipping_cost:
          pendingTransition.targetStatus === "Siap_Kirim"
            ? String(Math.max(0, Number(transShippingCost) || 0))
            : undefined,
        tracking_number:
          pendingTransition.targetStatus === "Dikirim"
            ? transTrackingNumber.trim() || null
            : undefined,
        note: transNote.trim() || undefined,
      },
    );
    if (ok) {
      setPendingTransition(null);
    }
  };

  const handleOpenShippedWa = async (order: ScmOrder) => {
    setWaLoadingOrderId(order.order_id);
    try {
      const prepared = await prepareWaMutation.mutateAsync({
        event_type: "ORDER_SHIPPED",
        order_id: order.order_id,
      });
      setWaPreviewData(prepared);
      if (prepared.delivery_status === "SENT") {
        showToast("Notifikasi WA resi terkirim otomatis via gateway", "success");
      }
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal menyiapkan pesan WA resi."), "error");
    } finally {
      setWaLoadingOrderId(null);
    }
  };

  const advanceOrderStatus = (order: ScmOrder) => {
    const nextStatus = getNextAllowedStatus(order);
    if (!nextStatus) return;
    requestMoveOrderToStatus(order, nextStatus);
  };

  const handleDragStart = (e: React.DragEvent, orderId: number) => {
    setDraggedOrderId(orderId);
    e.dataTransfer.setData("text/plain", String(orderId));
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragEnd = () => {
    setDraggedOrderId(null);
    setDragOverStatus(null);
  };

  const handleColumnDragOver = (e: React.DragEvent, colStatus: OrderStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStatus !== colStatus) {
      setDragOverStatus(colStatus);
    }
  };

  const handleColumnDrop = (e: React.DragEvent, colStatus: OrderStatus) => {
    e.preventDefault();
    const idFromTransfer = Number(e.dataTransfer.getData("text/plain"));
    const targetId = draggedOrderId ?? (Number.isFinite(idFromTransfer) ? idFromTransfer : null);
    setDraggedOrderId(null);
    setDragOverStatus(null);

    if (!targetId || !canEditScm) return;
    const order = orders.find((o) => o.order_id === targetId);
    if (!order) return;
    requestMoveOrderToStatus(order, colStatus);
  };

  if (isLoading) {
    return <KanbanSkeleton columns={5} cardsPerColumn={2} />;
  }

  if (isError) {
    return (
      <QueryErrorState
        title="Gagal memuat papan produksi"
        message="Tidak dapat mengambil daftar pesanan SCM dari server."
        onRetry={onRetry}
        retrying={isFetching}
      />
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Tarik dan lepas (<em>drag &amp; drop</em>) kartu pesanan ke kolom tahap berikutnya yang
        berurutan, atau klik tombol <strong>Tahap Berikutnya</strong>. Tahap{" "}
        <strong>Karantina</strong>, <strong>Siap Kirim</strong>, dan <strong>Dikirim</strong> akan
        membuka form input nomor dokumen / ongkir / resi.
      </p>

      {dpReadyOrders.length > 0 && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
          <p className="text-xs font-bold text-sky-900">
            Siap Masuk Produksi (DP 50% Sudah Terverifikasi — bisa ditarik ke kolom Produksi)
          </p>
          <div className="mt-2.5 flex flex-wrap gap-3">
            {dpReadyOrders.map((order) => {
              const blockedByPo = order.requires_supplier_po;
              const canDragCard = canEditScm && !blockedByPo;
              return (
                <div
                  key={order.order_id}
                  draggable={canDragCard}
                  onDragStart={(e) => {
                    if (!canDragCard) return;
                    handleDragStart(e, order.order_id);
                  }}
                  onDragEnd={handleDragEnd}
                  className={`flex flex-wrap items-center gap-3 rounded-lg border px-3.5 py-2 text-xs transition-all ${
                    blockedByPo
                      ? "border-amber-300 bg-amber-50/80"
                      : "border-sky-200 bg-white"
                  } ${
                    canDragCard ? "cursor-grab hover:border-emerald-600 active:cursor-grabbing" : ""
                  } ${draggedOrderId === order.order_id ? "opacity-50 ring-2 ring-emerald-700" : ""}`}
                >
                  {canDragCard && <GripVertical className="h-4 w-4 shrink-0 text-slate-400" />}
                  <div>
                    <p className="font-bold text-slate-900">{order.order_number}</p>
                    <p className="text-slate-600">{order.customer.customer_name}</p>
                    {blockedByPo && (
                      <p className="mt-0.5 text-[11px] font-medium text-amber-800">
                        {order.has_po
                          ? "Menunggu PO Supplier Diterima"
                          : "Stok produk 0 — wajib beli bahan ke supplier dahulu"}
                      </p>
                    )}
                  </div>
                  {canEditScm && blockedByPo && onGoToBomPo ? (
                    <button
                      type="button"
                      onClick={() => onGoToBomPo(order.order_id)}
                      className="inline-flex items-center gap-1 rounded-md bg-amber-700 px-2.5 py-1.5 font-medium text-white hover:bg-amber-800"
                    >
                      {order.has_po ? "Cek PO Supplier" : "Beli ke Supplier"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    canEditScm &&
                    !blockedByPo && (
                      <LoadingButton
                        type="button"
                        size="sm"
                        variant="primary"
                        loading={updateStatusMutation.isPending && advancingOrderId === order.order_id}
                        loadingText="Memproses..."
                        disabled={updateStatusMutation.isPending}
                        onClick={() => {
                          setAdvancingOrderId(order.order_id);
                          advanceOrderStatus(order);
                        }}
                      >
                        <span>Mulai Produksi</span>
                        <ArrowRight className="ml-1 inline h-3.5 w-3.5" />
                      </LoadingButton>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="scrollbar-thin flex snap-x gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible">
        {KANBAN_COLUMNS.map((colStatus) => {
          const colOrders = orders.filter((o) => o.order_status === colStatus);
          const isOver = dragOverStatus === colStatus && draggedOrder !== null;
          const expectedNext = draggedOrder ? getNextAllowedStatus(draggedOrder) : null;
          const isSameColumn = draggedOrder?.order_status === colStatus;
          const isValidTarget =
            draggedOrder !== null &&
            expectedNext === colStatus &&
            !(colStatus === "Produksi" && draggedOrder.requires_supplier_po) &&
            !(colStatus === "Dikirim" && !draggedOrder.settlement_paid);

          const columnHighlight = isOver
            ? isValidTarget
              ? "border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-600/20"
              : isSameColumn
                ? "border-slate-300 bg-slate-100/90"
                : "border-red-400 bg-red-50/70 ring-2 ring-red-400/20"
            : draggedOrder && isValidTarget
              ? "border-emerald-400 border-dashed bg-emerald-50/30"
              : "border-slate-200 bg-slate-100/70";

          return (
            <div
              key={colStatus}
              onDragOver={(e) => handleColumnDragOver(e, colStatus)}
              onDragLeave={() => {
                if (dragOverStatus === colStatus) setDragOverStatus(null);
              }}
              onDrop={(e) => handleColumnDrop(e, colStatus)}
              className={`flex min-h-[260px] min-w-[260px] shrink-0 snap-start flex-col rounded-xl border p-3 transition-colors lg:min-w-0 ${columnHighlight}`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <StatusBadge status={colStatus} />
                <span className="text-xs font-bold text-slate-500">{colOrders.length}</span>
              </div>

              {isOver && !isSameColumn && (
                <div
                  className={`mb-2.5 rounded-lg px-2.5 py-1.5 text-center text-[11px] font-semibold ${
                    isValidTarget ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-800"
                  }`}
                >
                  {isValidTarget
                    ? `Lepas di sini → ${colStatus.replaceAll("_", " ")}`
                    : colStatus === "Produksi" && draggedOrder?.requires_supplier_po
                      ? "Diblokir: wajib PO Supplier & Diterima dahulu"
                      : colStatus === "Dikirim" && draggedOrder && !draggedOrder.settlement_paid
                        ? "Diblokir: pelunasan belum Lunas"
                        : "Tidak bisa melompat / mundur tahap"}
                </div>
              )}

              <div className="flex-1 space-y-3">
                {colOrders.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 bg-white/60 py-6 text-center text-xs text-slate-400">
                    Kosong
                  </p>
                ) : (
                  colOrders.map((order) => (
                    <div
                      key={order.order_id}
                      draggable={canEditScm}
                      onDragStart={(e) => handleDragStart(e, order.order_id)}
                      onDragEnd={handleDragEnd}
                      className={`rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs transition-all ${
                        canEditScm
                          ? "cursor-grab hover:border-emerald-600/60 hover:shadow-xs active:cursor-grabbing"
                          : ""
                      } ${
                        draggedOrderId === order.order_id
                          ? "scale-[0.98] opacity-50 ring-2 ring-emerald-700"
                          : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          {canEditScm && (
                            <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span className="text-xs font-bold text-slate-900">
                            {order.order_number}
                          </span>
                        </div>
                        <StatusBadge status={order.customer.customer_type} />
                      </div>
                      <p className="mt-1 text-xs font-medium text-slate-700">
                        {order.customer.customer_name}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {order.items.map((i) => `${i.qty}x ${i.sku_code}`).join(", ")}
                      </p>
                      {order.quarantine_doc_number && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          Karantina: <strong>{order.quarantine_doc_number}</strong>
                        </p>
                      )}
                      {order.tracking_number && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Resi: <strong>{order.tracking_number}</strong>
                        </p>
                      )}
                      {colStatus === "Dikirim" &&
                        nowDate &&
                        (() => {
                          const shippedInfo = getShippedDurationInfo(order.shipped_at, nowDate);
                          if (!shippedInfo) return null;
                          return (
                            <p className="mt-1.5 flex items-center gap-1 rounded-md bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-900">
                              <Clock className="h-3 w-3 shrink-0" />
                              <span>
                                {shippedInfo.daysShipped === 0
                                  ? `Dikirim hari ini • Auto-selesai dlm ${shippedInfo.daysRemaining} hari`
                                  : shippedInfo.daysRemaining > 0
                                    ? `Dikirim ${shippedInfo.daysShipped} hari lalu • Auto-selesai dlm ${shippedInfo.daysRemaining} hari`
                                    : `Dikirim ${shippedInfo.daysShipped} hari lalu • Segera selesai otomatis`}
                              </span>
                            </p>
                          );
                        })()}
                      {colStatus === "Dikirim" && order.last_shipped_wa && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-800">
                          <MessageCircle className="h-3 w-3 shrink-0" />
                          <span>
                            {order.last_shipped_wa.delivery_status === "SENT"
                              ? `WA Resi terkirim (${formatDate(order.last_shipped_wa.created_at)})`
                              : `WA Resi disiapkan (${formatDate(order.last_shipped_wa.created_at)})`}
                          </span>
                        </p>
                      )}
                      {colStatus === "Siap_Kirim" && !order.settlement_paid && (
                        <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
                          Menunggu pelunasan Lunas sebelum dikirim
                        </p>
                      )}
                      {colStatus === "Dikirim" && order.tracking_number && (
                        <LoadingButton
                          type="button"
                          size="sm"
                          variant="secondary"
                          icon={<MessageCircle className="h-3.5 w-3.5 text-emerald-700" />}
                          loading={
                            prepareWaMutation.isPending && waLoadingOrderId === order.order_id
                          }
                          loadingText="Menyiapkan WA..."
                          disabled={prepareWaMutation.isPending}
                          onClick={() => void handleOpenShippedWa(order)}
                          className="mt-2.5 w-full py-1.5"
                        >
                          {order.last_shipped_wa ? "Kirim Ulang WA Resi" : "Kirim WA Resi"}
                        </LoadingButton>
                      )}
                      {canEditScm && (
                        <LoadingButton
                          type="button"
                          size="sm"
                          variant="primary"
                          loading={
                            updateStatusMutation.isPending && advancingOrderId === order.order_id
                          }
                          loadingText="Memproses..."
                          disabled={updateStatusMutation.isPending}
                          onClick={() => {
                            setAdvancingOrderId(order.order_id);
                            advanceOrderStatus(order);
                          }}
                          className="mt-3 w-full py-2"
                        >
                          <span>{colStatus === "Dikirim" ? "Selesaikan Order" : "Tahap Berikutnya"}</span>
                          <ArrowRight className="ml-1 inline h-3.5 w-3.5" />
                        </LoadingButton>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Arsip Order Selesai di SCM (Tabel List dengan Pagination, Terbaru -> Terlama) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Order Selesai ({completedOrders.length})
            </h3>
            <p className="text-xs text-slate-500">
              Daftar pesanan yang telah selesai dikirim (diurutkan dari terbaru ke terlama)
            </p>
          </div>
        </div>
        <DataTable
          data={completedOrders}
          columns={completedOrderColumns}
          rowKey={(o) => o.order_id}
          pageSize={10}
          searchPlaceholder="Cari nomor order, pelanggan, atau nomor resi..."
          searchKeys={(o) =>
            `${o.order_number} ${o.customer.customer_name} ${o.tracking_number ?? ""} ${o.quarantine_doc_number ?? ""}`
          }
          emptyTitle="Belum ada order selesai"
          emptyDescription="Pesanan yang sudah selesai dikirim akan muncul di daftar ini."
        />
      </div>

      {/* Modal Detail Order Selesai */}
      <Modal
        open={detailOrder !== null}
        onClose={() => setDetailOrder(null)}
        size="xl"
        title={
          detailOrder ? (
            <div className="flex flex-wrap items-center gap-2">
              <span>{detailOrder.order_number}</span>
              <StatusBadge status={detailOrder.order_status} />
              <StatusBadge status={detailOrder.customer.customer_type} />
            </div>
          ) : (
            "Detail Order"
          )
        }
        subtitle={
          detailOrder
            ? `${detailOrder.customer.customer_name} • ${
                detailOrder.order_channel === "PO_Besar" ? "PO Besar (B2B)" : "Online (B2C)"
              } • ${formatDateTime(detailOrder.order_date)}`
            : undefined
        }
        footer={
          <LoadingButton
            variant="primary"
            size="sm"
            onClick={() => setDetailOrder(null)}
            className="w-full sm:w-auto"
          >
            Tutup
          </LoadingButton>
        }
      >
        {detailOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs sm:grid-cols-3">
              <div>
                <p className="text-slate-500">Total Pesanan</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                  {formatRupiah(detailOrder.total_amount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Ongkos Kirim</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                  {formatRupiah(detailOrder.shipping_cost)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Pelunasan</p>
                <p className="mt-0.5 text-sm font-bold text-emerald-800">
                  {detailOrder.settlement_paid ? "Lunas" : "Belum Lunas"}
                </p>
              </div>
              <div>
                <p className="text-slate-500">No. Resi</p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {detailOrder.tracking_number ?? "—"}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-slate-500">No. Dokumen Karantina</p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {detailOrder.quarantine_doc_number ?? "—"}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daftar Produk ({detailOrder.items.length})
              </h3>
              <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
                {detailOrder.items.map((item) => (
                  <div
                    key={item.order_item_id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{item.product_name}</p>
                      <p className="text-[11px] text-slate-500">SKU: {item.sku_code}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 font-semibold text-slate-800 tabular-nums">
                      {item.qty} unit
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Input Logistik Transisi Kanban */}
      <Modal
        open={pendingTransition !== null}
        onClose={() => setPendingTransition(null)}
        size="md"
        preventClose={updateStatusMutation.isPending}
        title={
          pendingTransition
            ? `Pindah ke ${pendingTransition.targetStatus.replaceAll("_", " ")}`
            : ""
        }
        subtitle={
          pendingTransition
            ? `${pendingTransition.order.order_number} — ${pendingTransition.order.customer.customer_name}`
            : undefined
        }
      >
        {pendingTransition && (
          <form onSubmit={handleConfirmModal} className="space-y-4">
            {pendingTransition.targetStatus === "Karantina" && (
              <FormField
                label="Nomor Dokumen Karantina (Opsional)"
                hint="Isi nomor surat karantina bila pengiriman antar-pulau / memerlukan izin."
              >
                <input
                  type="text"
                  value={transQuarantineDoc}
                  onChange={(e) => setTransQuarantineDoc(e.target.value)}
                  placeholder="Contoh: KRN-2026-11-021"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </FormField>
            )}

            {pendingTransition.targetStatus === "Siap_Kirim" && (
              <FormField
                label="Ongkos Kirim (Rp)"
                required
                hint={
                  pendingTransition.order.order_channel === "PO_Besar"
                    ? "Invoice Pelunasan (sisa 50% + ongkir) akan diterbitkan otomatis di Finance."
                    : "Biaya pengiriman untuk pesanan B2C."
                }
              >
                <input
                  type="number"
                  min={0}
                  value={transShippingCost}
                  onChange={(e) => setTransShippingCost(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  required
                />
              </FormField>
            )}

            {pendingTransition.targetStatus === "Dikirim" && (
              <FormField label="Nomor Resi Pengiriman" required>
                <input
                  type="text"
                  value={transTrackingNumber}
                  onChange={(e) => setTransTrackingNumber(e.target.value)}
                  placeholder="Contoh: JNE-CARGO-991022"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </FormField>
            )}

            <FormField label="Catatan Tahap (Opsional)">
              <input
                type="text"
                value={transNote}
                onChange={(e) => setTransNote(e.target.value)}
                placeholder="Contoh: Barang sudah dikemas rapi"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>

            {modalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {modalError}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
              <LoadingButton
                variant="secondary"
                onClick={() => setPendingTransition(null)}
                disabled={updateStatusMutation.isPending}
                className="w-full sm:w-auto"
              >
                Batal
              </LoadingButton>
              <LoadingButton
                type="submit"
                variant="primary"
                loading={updateStatusMutation.isPending}
                loadingText="Memproses..."
                className="w-full sm:w-auto"
              >
                Simpan &amp; Pindahkan
              </LoadingButton>
            </div>
          </form>
        )}
      </Modal>

      <WhatsAppPreviewModal
        data={waPreviewData}
        title="Kirim Nomor Resi via WhatsApp Bisnis"
        actionLabel="Buka WhatsApp & Kirim Resi"
        onClose={() => setWaPreviewData(null)}
      />
    </div>
  );
}
