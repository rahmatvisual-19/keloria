"use client";

import React, { useState } from "react";
import { Trash2, X } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";
import {
  SalesMaterialOption,
  SalesProduct,
  useCreateProductMutation,
  useUpdateProductMutation,
} from "@/lib/api/sales";
import { toDecimalString } from "@/lib/money";
import { extractErrorMessage } from "./utils";

const PRODUCT_CATEGORY_OPTIONS = [
  "Tepung & Suplemen",
  "Minuman Herbal",
  "Makanan & Camilan",
  "Perawatan & Minyak",
  "Lainnya",
];

const PRODUCT_UNIT_OPTIONS = ["pcs", "box", "botol", "cup", "pack", "sachet", "kg", "gram"];

interface ProductFormModalProps {
  open: boolean;
  editingProduct: SalesProduct | null;
  suggestedSku: string;
  materials: SalesMaterialOption[];
  onClose: () => void;
}

function ProductFormModalBody({
  editingProduct,
  suggestedSku,
  materials,
  onClose,
}: Omit<ProductFormModalProps, "open">) {
  const { showToast } = useToast();
  const createProductMutation = useCreateProductMutation();
  const updateProductMutation = useUpdateProductMutation();

  const [prodSku, setProdSku] = useState(editingProduct?.sku_code ?? suggestedSku);
  const [prodName, setProdName] = useState(editingProduct?.product_name ?? "");
  const [prodVariant, setProdVariant] = useState(editingProduct?.variant_size ?? "");
  const [prodCategory, setProdCategory] = useState(editingProduct?.category ?? "Tepung & Suplemen");
  const [prodUnit, setProdUnit] = useState(editingProduct?.unit ?? "pcs");
  const [prodPrice, setProdPrice] = useState(
    editingProduct ? String(Number(editingProduct.unit_price)) : "50000",
  );
  const [prodStock, setProdStock] = useState(
    editingProduct ? String(editingProduct.stock_online) : "0",
  );
  const [prodMinStock, setProdMinStock] = useState(
    editingProduct ? String(editingProduct.min_stock_threshold) : "5",
  );
  const [prodBom, setProdBom] = useState<{ material_id: number; qty_per_unit: number }[]>(
    editingProduct
      ? editingProduct.bom_items.map((b) => ({
          material_id: b.material_id,
          qty_per_unit: b.qty_per_unit,
        }))
      : [],
  );
  const [prodError, setProdError] = useState<string | null>(null);

  const isSaving = createProductMutation.isPending || updateProductMutation.isPending;

  const categoryOptions = PRODUCT_CATEGORY_OPTIONS.includes(prodCategory)
    ? PRODUCT_CATEGORY_OPTIONS
    : [prodCategory, ...PRODUCT_CATEGORY_OPTIONS];
  const unitOptions = PRODUCT_UNIT_OPTIONS.includes(prodUnit)
    ? PRODUCT_UNIT_OPTIONS
    : [prodUnit, ...PRODUCT_UNIT_OPTIONS];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProdError(null);

    const cleanSku = prodSku.trim().toUpperCase();
    if (cleanSku.length < 2 || prodName.trim().length < 2) {
      setProdError("Kode SKU dan nama produk minimal 2 karakter.");
      return;
    }

    const bomMap = new Map<number, number>();
    for (const row of prodBom) {
      if (row.material_id > 0 && row.qty_per_unit > 0) {
        bomMap.set(row.material_id, (bomMap.get(row.material_id) ?? 0) + row.qty_per_unit);
      }
    }
    const bomItemsPayload = Array.from(bomMap.entries()).map(([material_id, qty_per_unit]) => ({
      material_id,
      qty_per_unit,
    }));

    const payload = {
      sku_code: cleanSku,
      product_name: prodName.trim(),
      variant_size: prodVariant.trim() || null,
      category: prodCategory.trim(),
      unit: prodUnit.trim(),
      unit_price: toDecimalString(Math.max(0, Number(prodPrice) || 0)),
      stock_online: Math.max(0, Math.floor(Number(prodStock) || 0)),
      min_stock_threshold: Math.max(0, Math.floor(Number(prodMinStock) || 0)),
      bom_items: bomItemsPayload,
    };

    try {
      if (editingProduct) {
        await updateProductMutation.mutateAsync({
          productId: editingProduct.product_id,
          payload,
        });
        showToast(`Produk ${cleanSku} berhasil diperbarui`);
      } else {
        await createProductMutation.mutateAsync(payload);
        showToast(`Produk baru ${cleanSku} berhasil ditambahkan`);
      }
      onClose();
    } catch (err) {
      setProdError(extractErrorMessage(err, "Gagal menyimpan produk."));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            {editingProduct ? `Edit Produk ${editingProduct.sku_code}` : "Tambah Produk & BOM Baru"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Kode SKU" required>
              <input
                type="text"
                value={prodSku}
                onChange={(e) => setProdSku(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                required
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Nama Produk" required>
                <input
                  type="text"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Contoh: MoriFlour (Tepung Daun Kelor)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </FormField>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Varian / Ukuran">
              <input
                type="text"
                value={prodVariant}
                onChange={(e) => setProdVariant(e.target.value)}
                placeholder="200g / 200ml"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField label="Kategori" required>
              <select
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                required
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Satuan" required>
              <select
                value={prodUnit}
                onChange={(e) => setProdUnit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                required
              >
                {unitOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Harga Jual (Rp)" required>
              <input
                type="number"
                min={0}
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                required
              />
            </FormField>
            <FormField label="Stok Online">
              <input
                type="number"
                min={0}
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </FormField>
            <FormField label="Batas Min. Stok">
              <input
                type="number"
                min={0}
                value={prodMinStock}
                onChange={(e) => setProdMinStock(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </FormField>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">
                Komposisi Bahan Baku (BOM per 1 unit)
              </span>
              {materials.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setProdBom((prev) => [
                      ...prev,
                      { material_id: materials[0].material_id, qty_per_unit: 1 },
                    ])
                  }
                  className="text-xs font-semibold text-emerald-800 hover:underline"
                >
                  + Tambah Bahan
                </button>
              )}
            </div>
            {materials.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Belum ada master bahan baku aktif di modul SCM. Tambahkan bahan baku di SCM terlebih
                dahulu untuk mengatur komposisi BOM.
              </p>
            ) : (
              <div className="space-y-2">
                {prodBom.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={row.material_id}
                      onChange={(e) => {
                        const mid = Number(e.target.value);
                        setProdBom((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, material_id: mid } : r)),
                        );
                      }}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    >
                      {materials.map((m) => (
                        <option key={m.material_id} value={m.material_id}>
                          {m.material_name} ({m.unit})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.0001"
                      min={0.0001}
                      value={row.qty_per_unit}
                      onChange={(e) => {
                        const q = Number(e.target.value) || 0;
                        setProdBom((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, qty_per_unit: q } : r)),
                        );
                      }}
                      className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-right text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setProdBom((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {prodError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {prodError}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {isSaving ? "Menyimpan..." : "Simpan Produk"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ProductFormModal(props: ProductFormModalProps) {
  if (!props.open) return null;
  const key = props.editingProduct ? `edit-${props.editingProduct.product_id}` : "create-product";
  return <ProductFormModalBody key={key} {...props} />;
}
