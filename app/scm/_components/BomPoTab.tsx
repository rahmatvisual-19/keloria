"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Calculator, FileText } from "lucide-react";
import { ActionMenu, ActionMenuItem } from "@/components/ui/ActionMenu";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { FormField } from "@/components/ui/FormField";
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
import { multiplyMoney, toDecimalString } from "@/lib/money";
import { extractErrorMessage, isEligibleBomOrder, TableLoadingState } from "./utils";

interface BomPoTabProps {
  orders: ScmOrder[];
  suppliers: ScmSupplier[];
  canCreateScm: boolean;
  canEditScm: boolean;
}

export function BomPoTab({ orders, suppliers, canCreateScm, canEditScm }: BomPoTabProps) {
  const { showToast } = useToast();

  // Hanya order B2B (PO_Besar) dengan DP 50% terverifikasi (bukan Menunggu_Pembayaran / Dibatalkan)
  const eligibleBomOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.order_channel === "PO_Besar" && isEligibleBomOrder(o.order_status),
      ),
    [orders],
  );

  const [selectedOrderId, setSelectedOrderId] = useState<number>(0);
  const [selectedSupplierId, setSelectedSupplierId] = useState<number>(0);
  const [bomOverrides, setBomOverrides] = useState<
    Record<number, { qty?: number; unit_cost?: number }>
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
      return {
        ...r,
        total_qty: ov?.qty !== undefined ? ov.qty : r.total_qty,
        unit_cost: ov?.unit_cost !== undefined ? ov.unit_cost : Number(r.default_cost),
      };
    });
  }, [bomQuery.data, bomOverrides]);

  const handleCreateSupplierPo = async () => {
    if (!effectiveOrderId || !effectiveSupplierId || bomRequirements.length === 0) return;

    const validItems = bomRequirements.filter((r) => r.total_qty > 0);
    if (validItems.length === 0) {
      showToast("Minimal 1 bahan baku memiliki kuantitas lebih dari 0.", "error");
      return;
    }

    try {
      const po = await createPoMutation.mutateAsync({
        order_id: effectiveOrderId,
        supplier_id: effectiveSupplierId,
        items: validItems.map((r) => ({
          material_id: r.material_id,
          qty_ordered: r.total_qty,
          unit: r.unit,
          package_cost: toDecimalString(r.unit_cost),
        })),
      });
      setBomOverrides({});
      showToast(
        `PO Supplier ${po.po_number} dibuat`,
        "success",
        `Total pembelian: ${formatRupiah(po.total_cost)}`,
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
          res.expense_auto_created
            ? "Biaya Pembelian Supplier otomatis tercatat di modul Finance."
            : undefined,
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
        if (po.po_status !== "Selesai" && canEditScm) {
          items.push({
            label: po.po_status === "Dipesan" ? "Tandai Diterima" : "Tandai Selesai",
            icon: <ArrowRight className="h-3.5 w-3.5" />,
            variant: "primary",
            onClick: () => handleAdvancePoStatus(po),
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
          Hanya order B2B dengan DP 50% terverifikasi yang dapat dihitung kebutuhan bahannya. Anda
          dapat menyesuaikan qty dan harga beli sebelum membuat PO.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <FormField label="Pilih Order (DP Lunas)">
            <select
              value={effectiveOrderId ?? 0}
              onChange={(e) => {
                setSelectedOrderId(Number(e.target.value));
                setBomOverrides({});
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {eligibleBomOrders.length === 0 ? (
                <option value={0}>Belum ada order B2B dengan DP terverifikasi</option>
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

          <FormField label="Pilih Supplier Tujuan PO">
            <select
              value={effectiveSupplierId}
              onChange={(e) => setSelectedSupplierId(Number(e.target.value))}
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
            <TableLoadingState rows={3} />
          </div>
        ) : effectiveOrderId !== null && bomRequirements.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center text-xs text-slate-500">
            Produk pada pesanan ini belum memiliki komposisi BOM. Atur komposisi BOM produk di
            modul Sales &amp; Marketing terlebih dahulu.
          </p>
        ) : (
          bomRequirements.length > 0 && (
            <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Bahan Baku</th>
                    <th className="px-4 py-2.5 text-right">Qty Dipesan (Editable)</th>
                    <th className="px-4 py-2.5 text-right">Harga/Satuan (Rp)</th>
                    <th className="px-4 py-2.5 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bomRequirements.map((r) => (
                    <tr key={r.material_id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {r.material_name} ({r.unit})
                      </td>
                      <td className="px-4 py-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min={0.01}
                          value={r.total_qty}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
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
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {canCreateScm && bomRequirements.length > 0 && effectiveSupplierId > 0 && (
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={createPoMutation.isPending}
              onClick={handleCreateSupplierPo}
              className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {createPoMutation.isPending ? "Membuat PO..." : "Buat PO ke Supplier"}
            </button>
          </div>
        )}
      </div>

      {poListQuery.isLoading ? (
        <TableLoadingState rows={5} />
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
