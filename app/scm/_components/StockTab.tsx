"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, PackagePlus } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { useProductsQuery } from "@/lib/api/sales";
import { useStockAlertsQuery, useStockPreparationMutation } from "@/lib/api/scm";
import { formatDate } from "@/lib/client/format";
import { extractErrorMessage, getTodayWib } from "./utils";

interface StockTabProps {
  canViewSales: boolean;
  canEditScm: boolean;
}

export function StockTab({ canViewSales, canEditScm }: StockTabProps) {
  const { showToast } = useToast();
  const productsQuery = useProductsQuery({ is_active: true, limit: 100 }, canViewSales);
  const stockAlertsQuery = useStockAlertsQuery(true);
  const stockPrepMutation = useStockPreparationMutation();

  const products = useMemo(() => productsQuery.data?.items ?? [], [productsQuery.data]);
  const [selectedProdId, setSelectedProdId] = useState<number>(0);
  const [prepQty, setPrepQty] = useState<number>(15);
  const [prepDate, setPrepDate] = useState<string>("");
  const [prepNote, setPrepNote] = useState<string>("");

  useEffect(() => {
    const id = window.setTimeout(() => {
      setPrepDate((prev) => prev || getTodayWib());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);
  const [prepHistory, setPrepHistory] = useState<
    { id: number; date: string; product: string; qty: number; note: string }[]
  >([]);

  const effectiveProdId = useMemo(() => {
    if (products.some((p) => p.product_id === selectedProdId)) return selectedProdId;
    return products[0]?.product_id ?? 0;
  }, [products, selectedProdId]);

  const handleAddOnlineStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProdId || prepQty <= 0) return;

    try {
      const res = await stockPrepMutation.mutateAsync({
        product_id: effectiveProdId,
        qty_added: prepQty,
        production_date: prepDate || undefined,
        note: prepNote.trim() || undefined,
      });

      setPrepHistory((prev) => [
        {
          id: Date.now(),
          date: res.production_date,
          product: `${res.sku_code} — ${res.product_name}`,
          qty: res.qty_added,
          note: res.note ?? "Persiapan stok online reguler",
        },
        ...prev,
      ]);
      setPrepNote("");
      showToast(
        "Stok online berhasil ditambahkan",
        "success",
        `${res.product_name} (+${res.qty_added} → stok sekarang: ${res.current_stock})`,
      );
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal menambah stok online."), "error");
    }
  };

  if (productsQuery.isLoading || stockAlertsQuery.isLoading) {
    return <TableSkeleton rows={6} columns={4} showToolbar />;
  }

  if (productsQuery.isError || stockAlertsQuery.isError) {
    return (
      <QueryErrorState
        title="Gagal memuat data stok online"
        message="Tidak dapat mengambil daftar stok produk atau peringatan stok dari server."
        onRetry={() => {
          void productsQuery.refetch();
          void stockAlertsQuery.refetch();
        }}
        retrying={productsQuery.isFetching || stockAlertsQuery.isFetching}
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Daftar Stok Produk Online ({stockAlertsQuery.data?.count ?? 0} Alert)
          </h2>
          {products.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Belum ada produk aktif pada katalog.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {products.map((p) => {
                const isLow = p.stock_online <= p.min_stock_threshold;
                return (
                  <div
                    key={p.product_id}
                    className="flex items-center justify-between py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {p.product_name}
                        {p.variant_size ? ` (${p.variant_size})` : ""}
                      </p>
                      <p className="text-xs text-slate-500">
                        SKU: {p.sku_code} • Batas minimum: {p.min_stock_threshold} {p.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                          isLow
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-50 text-emerald-800"
                        }`}
                      >
                        Stok: {p.stock_online} {p.unit}
                      </span>
                      {isLow && (
                        <span className="rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                          Alert Stock
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {prepHistory.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="mb-2 text-sm font-bold text-slate-900">
              Riwayat Persiapan Produk Sesi Ini
            </h3>
            <div className="divide-y divide-slate-100 text-xs">
              {prepHistory.map((h) => (
                <div key={h.id} className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-slate-900">{h.product}</p>
                    <p className="text-slate-500">
                      {formatDate(h.date)} • {h.note}
                    </p>
                  </div>
                  <span className="font-bold text-emerald-800">+{h.qty}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <PackagePlus className="h-4 w-4 text-emerald-700" />
          Persiapan Produk (Tambah Stok Online)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Catat hasil produksi stok tipis untuk etalase penjualan online B2C.
        </p>
        <form onSubmit={handleAddOnlineStock} className="mt-4 space-y-4">
          <FormField label="Pilih Produk" required>
            <select
              value={effectiveProdId}
              onChange={(e) => setSelectedProdId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {products.map((p) => (
                <option key={p.product_id} value={p.product_id}>
                  {p.sku_code} — {p.product_name}
                  {p.variant_size ? ` (${p.variant_size})` : ""}
                </option>
              ))}
            </select>
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Jumlah Produksi" required>
              <input
                type="number"
                min={1}
                value={prepQty}
                onChange={(e) => setPrepQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </FormField>
            <FormField label="Tanggal Produksi" required>
              <input
                type="date"
                value={prepDate}
                onChange={(e) => setPrepDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
          </div>

          <FormField label="Catatan">
            <input
              type="text"
              value={prepNote}
              onChange={(e) => setPrepNote(e.target.value)}
              placeholder="Contoh: Batch produksi pagi"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </FormField>

          <LoadingButton
            type="submit"
            variant="primary"
            loading={stockPrepMutation.isPending}
            loadingText="Menyimpan..."
            disabled={!canEditScm || !effectiveProdId}
            className="w-full py-2.5"
          >
            Simpan Tambahan Stok
          </LoadingButton>
        </form>
      </div>
    </div>
  );
}
