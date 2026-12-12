"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Building2, Calculator, ExternalLink, FileText } from "lucide-react";
import { ActionMenu, ActionMenuItem } from "@/components/ui/ActionMenu";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import {
  ScmOrder,
  ScmPurchaseOrder,
  ScmSupplier,
  useCreatePurchaseOrderMutation,
  useOrderBomQuery,
  usePurchaseOrdersQuery,
  useUpdatePoStatusMutation,
} from "@/lib/api/scm";
import { formatDate, formatRupiah } from "@/lib/client/format";
import { openProtectedDocument } from "@/lib/client/http";
import { addMoney, multiplyMoney, toDecimalString } from "@/lib/money";
import { extractErrorMessage, isEligibleBomOrder } from "./utils";

interface BomPoTabProps {
  orders: ScmOrder[];
  suppliers: ScmSupplier[];
  canCreateScm: boolean;
  canEditScm: boolean;
  initialOrderId?: number | null;
}

export function BomPoTab({
  orders,
  suppliers,
  canCreateScm,
  canEditScm,
  initialOrderId,
}: BomPoTabProps) {
  const { showToast } = useToast();

  // Hanya order B2B (PO_Besar) yang sedang tahap pengadaan & produksi (DP_Lunas atau Produksi)
  const eligibleBomOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.order_channel === "PO_Besar" && isEligibleBomOrder(o.order_status),
      ),
    [orders],
  );

  const [selectedOrderId, setSelectedOrderId] = useState<number>(initialOrderId ?? 0);
  const [selectedSupplierId, setSelectedSupplierId] = useState<number>(0);
  const [bomOverrides, setBomOverrides] = useState<
    Record<number, { qty?: number; unit_cost?: number; supplier_id?: number }>
  >({});

  const effectiveOrderId = useMemo(() => {
    if (eligibleBomOrders.some((o) => o.order_id === selectedOrderId)) return selectedOrderId;
    return eligibleBomOrders[0]?.order_id ?? null;
  }, [eligibleBomOrders, selectedOrderId]);

  const effectiveSupplierId = useMemo(() => {
    if (suppliers.some((s) => s.supplier_id === selectedSupplierId)) return selectedSupplierId;
    return suppliers[0]?.supplier_id ?? 0;
  }, [suppliers, selectedSupplierId]);

  const bomQuery = useOrderBomQuery(effectiveOrderId, effectiveOrderId !== null);
  const poListQuery = usePurchaseOrdersQuery(true);
  const createPoMutation = useCreatePurchaseOrderMutation();
  const updatePoStatusMutation = useUpdatePoStatusMutation();

  const bomRequirements = useMemo(() => {
    const rows = bomQuery.data?.requirements ?? [];
    return rows.map((r) => {
      const ov = bomOverrides[r.material_id];
      const chosenSupplierId =
        ov?.supplier_id && suppliers.some((s) => s.supplier_id === ov.supplier_id)
          ? ov.supplier_id
          : effectiveSupplierId;
      return {
        ...r,
        total_qty: ov?.qty !== undefined ? ov.qty : r.total_qty,
        unit_cost: ov?.unit_cost !== undefined ? ov.unit_cost : Number(r.default_cost),
        supplier_id: chosenSupplierId,
      };
    });
  }, [bomQuery.data, bomOverrides, suppliers, effectiveSupplierId]);

  const groupedPoBySupplier = useMemo(() => {
    const map = new Map<
      number,
      {
        supplier: ScmSupplier;
        items: typeof bomRequirements;
        totalCost: string;
      }
    >();

    for (const row of bomRequirements) {
      if (row.total_qty <= 0 || row.supplier_id <= 0) continue;
      const supplier = suppliers.find((s) => s.supplier_id === row.supplier_id);
      if (!supplier) continue;

      const rowSubtotal = multiplyMoney(toDecimalString(row.unit_cost), row.total_qty);
      const existing = map.get(supplier.supplier_id);
      if (existing) {
        existing.items.push(row);
        existing.totalCost = addMoney(existing.totalCost, rowSubtotal);
      } else {
        map.set(supplier.supplier_id, {
          supplier,
          items: [row],
          totalCost: rowSubtotal,
        });
      }
    }

    return Array.from(map.values());
  }, [bomRequirements, suppliers]);

  const handleApplyDefaultSupplierToAll = (nextSupplierId: number) => {
    setSelectedSupplierId(nextSupplierId);
    setBomOverrides((prev) => {
      const next = { ...prev };
      for (const row of bomRequirements) {
        next[row.material_id] = { ...next[row.material_id], supplier_id: nextSupplierId };
      }
      return next;
    });
  };

  const handleCreateSupplierPo = async () => {
    if (!effectiveOrderId || bomRequirements.length === 0) return;

    if (groupedPoBySupplier.length === 0) {
      showToast("Minimal 1 bahan baku memiliki kuantitas > 0 dan supplier tujuan.", "error");
      return;
    }

    try {
      const createdPos: ScmPurchaseOrder[] = [];
      let grandTotal = "0.00";

      for (const group of groupedPoBySupplier) {
        const po = await createPoMutation.mutateAsync({
          order_id: effectiveOrderId,
          supplier_id: group.supplier.supplier_id,
          items: group.items.map((r) => ({
            material_id: r.material_id,
            qty_ordered: r.total_qty,
            unit: r.unit,
            package_cost: toDecimalString(r.unit_cost),
          })),
        });
        createdPos.push(po);
        grandTotal = addMoney(grandTotal, po.total_cost);
      }

      setBomOverrides({});
      showToast(
        createdPos.length === 1
          ? `PO Supplier ${createdPos[0]!.po_number} dibuat`
          : `${createdPos.length} PO Supplier berhasil dibuat`,
        "success",
        `${createdPos.map((p) => p.po_number).join(", ")} • Total: ${formatRupiah(grandTotal)}`,
      );
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal membuat PO supplier."), "error");
    }
  };

  const handleAdvancePoStatus = async (po: ScmPurchaseOrder) => {
    const nextStatus = po.po_status === "Dipesan" ? "Diterima" : po.po_status === "Diterima" ? "Selesai" : null;
    if (!nextStatus) return;

    try {
      const res = await updatePoStatusMutation.mutateAsync({
        poId: po.po_id,
        po_status: nextStatus,
      });

      if (res.po_status === "Diterima") {
        showToast(
          `${res.po_number} berstatus Diterima`,
          "success",
          "Penerimaan bahan baku telah dikonfirmasi oleh SCM.",
        );
      } else {
        showToast(`${res.po_number} berstatus Selesai`);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal memperbarui status PO."), "error");
    }
  };

  const poColumns: ColumnDef<ScmPurchaseOrder>[] = [
    {
      key: "po_number",
      header: "No. PO",
      render: (po) => (
        <div>
          <p className="font-semibold text-slate-900">{po.po_number}</p>
          <p className="text-xs text-slate-500">Order: {po.order.order_number}</p>
        </div>
      ),
    },
    {
      key: "supplier",
      header: "Supplier",
      render: (po) => (
        <div>
          <p className="font-medium text-slate-900">{po.supplier.supplier_name}</p>
          <p className="text-xs text-slate-500">{formatDate(po.po_date)}</p>
        </div>
      ),
    },
    {
      key: "total",
      header: "Total Biaya",
      align: "right",
      render: (po) => <span className="font-semibold tabular-nums">{formatRupiah(po.total_cost)}</span>,
    },
    {
      key: "payment",
      header: "Pembayaran Finance",
      render: (po) =>
        po.is_paid ? (
          <div>
            <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
              Terverifikasi Finance
            </span>
            {po.paid_by_name && (
              <p className="mt-0.5 text-[11px] text-slate-500">Oleh {po.paid_by_name}</p>
            )}
          </div>
        ) : (
          <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
            Menunggu Verifikasi Finance
          </span>
        ),
    },
    {
      key: "status",
      header: "Status PO",
      render: (po) => <StatusBadge status={po.po_status} />,
    },
    {
      key: "action",
      header: "Aksi",
      align: "center",
      render: (po) => {
        const items: ActionMenuItem[] = [];
        const canReceive = po.po_status === "Dipesan" && po.is_paid;
        const canFinish = po.po_status === "Diterima";
        if ((canReceive || canFinish) && canEditScm) {
          items.push({
            label: po.po_status === "Dipesan" ? "Tandai Diterima" : "Tandai Selesai",
            icon: <ArrowRight className="h-3.5 w-3.5" />,
            variant: "primary",
            disabled: updatePoStatusMutation.isPending,
            onClick: () => handleAdvancePoStatus(po),
          });
        }
        if (po.is_paid) {
          items.push({
            label: "Lihat Bukti Bayar Finance",
            icon: <ExternalLink className="h-3.5 w-3.5" />,
            onClick: async () => {
              try {
                await openProtectedDocument(`/api/v1/finance/purchase-orders/${po.po_id}/proof`);
              } catch (err) {
                showToast(extractErrorMessage(err, "Gagal membuka bukti pembayaran PO."), "error");
              }
            },
          });
        }
        items.push({
          label: "Unduh PDF PO",
          icon: <FileText className="h-3.5 w-3.5" />,
          onClick: async () => {
            try {
              await openProtectedDocument(
                `/api/v1/scm/purchase-orders/${po.po_id}/pdf`,
                `${po.po_number}.pdf`,
              );
            } catch (err) {
              showToast(extractErrorMessage(err, "Gagal mengunduh PDF PO."), "error");
            }
          },
        });
        return <ActionMenu items={items} ariaLabel={`Aksi untuk ${po.po_number}`} />;
      },
    },
  ];

  const purchaseOrders = useMemo(() => poListQuery.data?.items ?? [], [poListQuery.data]);
  const existingPosForSelectedOrder = useMemo(
    () =>
      effectiveOrderId
        ? purchaseOrders.filter((po) => po.order_id === effectiveOrderId)
        : [],
    [purchaseOrders, effectiveOrderId],
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Calculator className="h-4 w-4 text-emerald-700" />
          Kalkulator Kebutuhan Bahan Baku (By Order)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Pilih order B2B dengan DP 50% terverifikasi, lalu atur supplier tujuan, qty, dan harga
          beli untuk masing-masing bahan baku. Sistem otomatis mengelompokkan PO per supplier.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <FormField label="Pilih Order (DP Lunas / Produksi)">
            <select
              value={effectiveOrderId ?? 0}
              onChange={(e) => {
                setSelectedOrderId(Number(e.target.value));
                setBomOverrides({});
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {eligibleBomOrders.length === 0 ? (
                <option value={0}>Belum ada order B2B pada tahap DP Lunas atau Produksi</option>
              ) : (
                eligibleBomOrders.map((o) => (
                  <option key={o.order_id} value={o.order_id}>
                    {o.order_number} — {o.customer.customer_name} (
                    {o.order_status.replaceAll("_", " ")})
                  </option>
                ))
              )}
            </select>
          </FormField>

          <FormField
            label="Supplier Default (Terapkan ke Semua Bahan)"
            hint="Opsional: pilih untuk mengisi supplier semua baris sekaligus, lalu ubah per bahan bila berbeda."
          >
            <select
              value={effectiveSupplierId}
              onChange={(e) => handleApplyDefaultSupplierToAll(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {suppliers.length === 0 ? (
                <option value={0}>Belum ada supplier aktif</option>
              ) : (
                suppliers.map((s) => (
                  <option key={s.supplier_id} value={s.supplier_id}>
                    {s.supplier_name} {s.contact_person ? `(${s.contact_person})` : ""}
                  </option>
                ))
              )}
            </select>
          </FormField>
        </div>

        {existingPosForSelectedOrder.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <strong>Catatan:</strong> Order ini sudah memiliki{" "}
            {existingPosForSelectedOrder.length} PO Supplier (
            {existingPosForSelectedOrder
              .map((p) => `${p.po_number} [${p.po_status}]`)
              .join(", ")}
            ). Pastikan tidak terjadi pembuatan PO ganda kecuali untuk pengadaan tambahan.
          </div>
        )}

        {bomQuery.isLoading && effectiveOrderId !== null ? (
          <div className="mt-4">
            <TableSkeleton rows={3} columns={5} />
          </div>
        ) : bomQuery.isError && effectiveOrderId !== null ? (
          <div className="mt-4">
            <QueryErrorState
              title="Gagal menghitung BOM"
              message="Tidak dapat memuat rincian kebutuhan bahan baku untuk pesanan ini."
              onRetry={() => void bomQuery.refetch()}
              retrying={bomQuery.isFetching}
            />
          </div>
        ) : effectiveOrderId !== null && bomRequirements.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center text-xs text-slate-500">
            Produk pada pesanan ini belum memiliki komposisi BOM. Atur komposisi BOM produk di
            modul Sales &amp; Marketing terlebih dahulu.
          </p>
        ) : (
          bomRequirements.length > 0 && (
            <div className="mt-4 space-y-4">
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Bahan Baku</th>
                      <th className="px-4 py-2.5">Supplier Tujuan</th>
                      <th className="px-4 py-2.5 text-right">Qty Dipesan (Editable)</th>
                      <th className="px-4 py-2.5 text-right">Harga/Satuan (Rp)</th>
                      <th className="px-4 py-2.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bomRequirements.map((r) => {
                      const isSkipped = r.total_qty <= 0;
                      return (
                        <tr
                          key={r.material_id}
                          className={isSkipped ? "bg-slate-50/70 opacity-60" : ""}
                        >
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            <span>
                              {r.material_name} ({r.unit})
                            </span>
                            {isSkipped && (
                              <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                Dilewati (Qty 0)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2">
                            <select
                              aria-label={`Supplier untuk ${r.material_name}`}
                              value={r.supplier_id}
                              onChange={(e) => {
                                const sid = Number(e.target.value);
                                setBomOverrides((prev) => ({
                                  ...prev,
                                  [r.material_id]: { ...prev[r.material_id], supplier_id: sid },
                                }));
                              }}
                              className="w-full min-w-[180px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                            >
                              {suppliers.length === 0 ? (
                                <option value={0}>Belum ada supplier</option>
                              ) : (
                                suppliers.map((s) => (
                                  <option key={s.supplier_id} value={s.supplier_id}>
                                    {s.supplier_name}
                                  </option>
                                ))
                              )}
                            </select>
                          </td>
                          <td className="px-4 py-2 text-right">
                            <input
                              type="number"
                              step="1"
                              min={0}
                              value={r.total_qty}
                              onChange={(e) => {
                                const parsed = Math.max(0, Number(e.target.value) || 0);
                                const val = Number(parsed.toFixed(4));
                                setBomOverrides((prev) => ({
                                  ...prev,
                                  [r.material_id]: { ...prev[r.material_id], qty: val },
                                }));
                              }}
                              className="w-24 rounded-md border border-slate-300 px-2 py-1 text-right text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-4 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={r.unit_cost}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                setBomOverrides((prev) => ({
                                  ...prev,
                                  [r.material_id]: { ...prev[r.material_id], unit_cost: val },
                                }));
                              }}
                              className="w-28 rounded-md border border-slate-300 px-2 py-1 text-right text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                            {formatRupiah(multiplyMoney(toDecimalString(r.unit_cost), r.total_qty))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {groupedPoBySupplier.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                  <p className="text-xs font-semibold text-emerald-950">
                    Ringkasan Pembuatan PO ({groupedPoBySupplier.length} Supplier Tujuan)
                  </p>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {groupedPoBySupplier.map((g) => (
                      <div
                        key={g.supplier.supplier_id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200/80 bg-white px-3 py-2 text-xs shadow-2xs"
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate font-bold text-slate-900">
                            <Building2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                            <span className="truncate">{g.supplier.supplier_name}</span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {g.items.map((it) => it.material_name).join(", ")}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                            {g.items.length} item
                          </span>
                          <p className="mt-1 font-bold text-slate-900 tabular-nums">
                            {formatRupiah(g.totalCost)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        )}

        {canCreateScm && bomRequirements.length > 0 && groupedPoBySupplier.length > 0 && (
          <div className="mt-4 flex justify-end">
            <LoadingButton
              type="button"
              variant="primary"
              loading={createPoMutation.isPending}
              loadingText="Membuat PO..."
              onClick={handleCreateSupplierPo}
            >
              {groupedPoBySupplier.length > 1
                ? `Buat ${groupedPoBySupplier.length} PO ke Supplier`
                : "Buat PO ke Supplier"}
            </LoadingButton>
          </div>
        )}
      </div>

      {poListQuery.isLoading ? (
        <TableSkeleton rows={5} columns={6} showToolbar />
      ) : poListQuery.isError ? (
        <QueryErrorState
          title="Gagal memuat daftar PO Supplier"
          message="Tidak dapat mengambil data Purchase Order dari server."
          onRetry={() => void poListQuery.refetch()}
          retrying={poListQuery.isFetching}
        />
      ) : (
        <DataTable
          data={purchaseOrders}
          columns={poColumns}
          rowKey={(po) => po.po_id}
          searchPlaceholder="Cari nomor PO, order, atau supplier..."
          searchKeys={(po) =>
            `${po.po_number} ${po.order.order_number} ${po.supplier.supplier_name}`
          }
          emptyTitle="Belum ada PO Supplier"
          emptyDescription="Pilih order DP Lunas pada kalkulator BOM di atas untuk membuat PO ke supplier."
        />
      )}
    </div>
  );
}
