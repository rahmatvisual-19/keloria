"use client";

import React, { useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { ActionMenu, ActionMenuItem } from "@/components/ui/ActionMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";
import {
  ScmMaterial,
  ScmSupplier,
  useCreateMaterialMutation,
  useCreateSupplierMutation,
  useDeleteMaterialMutation,
  useDeleteSupplierMutation,
  useUpdateMaterialMutation,
  useUpdateSupplierMutation,
} from "@/lib/api/scm";
import { formatRupiah } from "@/lib/client/format";
import { toDecimalString } from "@/lib/money";
import { extractErrorMessage } from "./utils";

interface MasterTabProps {
  materials: ScmMaterial[];
  suppliers: ScmSupplier[];
  canCreateScm: boolean;
  canEditScm: boolean;
  canDeleteScm: boolean;
}

export function MasterTab({
  materials,
  suppliers,
  canCreateScm,
  canEditScm,
  canDeleteScm,
}: MasterTabProps) {
  const { showToast } = useToast();

  const createMaterialMutation = useCreateMaterialMutation();
  const updateMaterialMutation = useUpdateMaterialMutation();
  const deleteMaterialMutation = useDeleteMaterialMutation();

  const createSupplierMutation = useCreateSupplierMutation();
  const updateSupplierMutation = useUpdateSupplierMutation();
  const deleteSupplierMutation = useDeleteSupplierMutation();

  // State Modal Bahan Baku
  const [matModalOpen, setMatModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<ScmMaterial | null>(null);
  const [matName, setMatName] = useState("");
  const [matUnit, setMatUnit] = useState("kg");
  const [matCost, setMatCost] = useState("40000");
  const [matError, setMatError] = useState<string | null>(null);
  const [deactivateMaterialTarget, setDeactivateMaterialTarget] = useState<ScmMaterial | null>(null);

  // State Modal Supplier
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<ScmSupplier | null>(null);
  const [supName, setSupName] = useState("");
  const [supPic, setSupPic] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supAddress, setSupAddress] = useState("");
  const [supError, setSupError] = useState<string | null>(null);
  const [deactivateSupplierTarget, setDeactivateSupplierTarget] = useState<ScmSupplier | null>(null);

  const openMaterialModal = (mat?: ScmMaterial) => {
    setMatError(null);
    if (mat) {
      setEditingMaterial(mat);
      setMatName(mat.material_name);
      setMatUnit(mat.unit);
      setMatCost(String(Number(mat.default_cost)));
    } else {
      setEditingMaterial(null);
      setMatName("");
      setMatUnit("kg");
      setMatCost("40000");
    }
    setMatModalOpen(true);
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setMatError(null);
    if (matName.trim().length < 2) {
      setMatError("Nama bahan baku minimal 2 karakter.");
      return;
    }

    const payload = {
      material_name: matName.trim(),
      unit: matUnit.trim() || "kg",
      default_cost: toDecimalString(Math.max(0, Number(matCost) || 0)),
    };

    try {
      if (editingMaterial) {
        await updateMaterialMutation.mutateAsync({
          materialId: editingMaterial.material_id,
          payload,
        });
        showToast(`Bahan baku ${payload.material_name} diperbarui`);
      } else {
        await createMaterialMutation.mutateAsync(payload);
        showToast(`Bahan baku ${payload.material_name} ditambahkan`);
      }
      setMatModalOpen(false);
    } catch (err) {
      setMatError(extractErrorMessage(err, "Gagal menyimpan bahan baku."));
    }
  };

  const handleConfirmDeactivateMaterial = async () => {
    if (!deactivateMaterialTarget) return;
    try {
      await deleteMaterialMutation.mutateAsync(deactivateMaterialTarget.material_id);
      showToast(`Bahan baku ${deactivateMaterialTarget.material_name} dinonaktifkan`, "info");
      setDeactivateMaterialTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal menonaktifkan bahan baku."), "error");
    }
  };

  const openSupplierModal = (sup?: ScmSupplier) => {
    setSupError(null);
    if (sup) {
      setEditingSupplier(sup);
      setSupName(sup.supplier_name);
      setSupPic(sup.contact_person ?? "");
      setSupPhone(sup.phone ?? "");
      setSupAddress(sup.address ?? "");
    } else {
      setEditingSupplier(null);
      setSupName("");
      setSupPic("");
      setSupPhone("");
      setSupAddress("");
    }
    setSupModalOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupError(null);
    if (supName.trim().length < 2) {
      setSupError("Nama supplier minimal 2 karakter.");
      return;
    }

    const payload = {
      supplier_name: supName.trim(),
      contact_person: supPic.trim() || null,
      phone: supPhone.trim() || null,
      address: supAddress.trim() || null,
    };

    try {
      if (editingSupplier) {
        await updateSupplierMutation.mutateAsync({
          supplierId: editingSupplier.supplier_id,
          payload,
        });
        showToast(`Supplier ${payload.supplier_name} diperbarui`);
      } else {
        await createSupplierMutation.mutateAsync(payload);
        showToast(`Supplier ${payload.supplier_name} ditambahkan`);
      }
      setSupModalOpen(false);
    } catch (err) {
      setSupError(extractErrorMessage(err, "Gagal menyimpan data supplier."));
    }
  };

  const handleConfirmDeactivateSupplier = async () => {
    if (!deactivateSupplierTarget) return;
    try {
      await deleteSupplierMutation.mutateAsync(deactivateSupplierTarget.supplier_id);
      showToast(`Supplier ${deactivateSupplierTarget.supplier_name} dinonaktifkan`, "info");
      setDeactivateSupplierTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal menonaktifkan supplier."), "error");
    }
  };

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        {/* DAFTAR BAHAN BAKU */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Daftar Bahan Baku ({materials.length})
            </h2>
            {canCreateScm && (
              <button
                type="button"
                onClick={() => openMaterialModal()}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Bahan
              </button>
            )}
          </div>
          {materials.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Belum ada bahan baku aktif. Klik &apos;Tambah Bahan&apos; untuk memulai.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 text-sm">
              {materials.map((m) => {
                const items: ActionMenuItem[] = [];
                if (canEditScm) {
                  items.push({
                    label: "Edit Bahan Baku",
                    icon: <Pencil className="h-3.5 w-3.5" />,
                    onClick: () => openMaterialModal(m),
                  });
                }
                if (canDeleteScm) {
                  items.push({
                    label: "Nonaktifkan Bahan",
                    icon: <Trash2 className="h-3.5 w-3.5" />,
                    variant: "danger",
                    onClick: () => setDeactivateMaterialTarget(m),
                  });
                }
                return (
                  <div key={m.material_id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900">{m.material_name}</p>
                      <p className="text-xs text-slate-500">Satuan: {m.unit}</p>
                    </div>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {formatRupiah(m.default_cost)}/{m.unit}
                    </span>
                    {items.length > 0 && (
                      <ActionMenu items={items} ariaLabel={`Aksi untuk ${m.material_name}`} />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* DAFTAR SUPPLIER */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Daftar Supplier ({suppliers.length})
            </h2>
            {canCreateScm && (
              <button
                type="button"
                onClick={() => openSupplierModal()}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Supplier
              </button>
            )}
          </div>
          {suppliers.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Belum ada supplier aktif. Klik &apos;Tambah Supplier&apos; untuk memulai.
            </p>
          ) : (
            <div className="space-y-3">
              {suppliers.map((s) => {
                const items: ActionMenuItem[] = [];
                if (canEditScm) {
                  items.push({
                    label: "Edit Supplier",
                    icon: <Pencil className="h-3.5 w-3.5" />,
                    onClick: () => openSupplierModal(s),
                  });
                }
                if (canDeleteScm) {
                  items.push({
                    label: "Nonaktifkan Supplier",
                    icon: <Trash2 className="h-3.5 w-3.5" />,
                    variant: "danger",
                    onClick: () => setDeactivateSupplierTarget(s),
                  });
                }
                return (
                  <div
                    key={s.supplier_id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900">{s.supplier_name}</p>
                      <p className="mt-1 text-slate-700">
                        PIC: {s.contact_person ?? "-"} • {s.phone ?? "-"}
                      </p>
                      <p className="mt-0.5 text-slate-500">{s.address ?? "-"}</p>
                    </div>
                    {items.length > 0 && (
                      <ActionMenu items={items} ariaLabel={`Aksi untuk ${s.supplier_name}`} />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal Tambah / Edit Bahan Baku */}
      {matModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editingMaterial ? "Edit Bahan Baku" : "Tambah Bahan Baku Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setMatModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMaterial} className="mt-4 space-y-4">
              <FormField label="Nama Bahan Baku" required>
                <input
                  type="text"
                  value={matName}
                  onChange={(e) => setMatName(e.target.value)}
                  placeholder="Contoh: Daun Kelor Segar"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Satuan" required>
                  <input
                    type="text"
                    value={matUnit}
                    onChange={(e) => setMatUnit(e.target.value)}
                    placeholder="kg / pcs / liter"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </FormField>
                <FormField label="Harga Default (Rp)" required>
                  <input
                    type="number"
                    min={0}
                    value={matCost}
                    onChange={(e) => setMatCost(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    required
                  />
                </FormField>
              </div>
              {matError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {matError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMatModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createMaterialMutation.isPending || updateMaterialMutation.isPending}
                  className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {createMaterialMutation.isPending || updateMaterialMutation.isPending
                    ? "Menyimpan..."
                    : "Simpan Bahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Supplier */}
      {supModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editingSupplier ? "Edit Data Supplier" : "Tambah Supplier Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setSupModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSupplier} className="mt-4 space-y-4">
              <FormField label="Nama Supplier" required>
                <input
                  type="text"
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Contoh: PT Tani Makmur Sentosa"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Kontak PIC">
                  <input
                    type="text"
                    value={supPic}
                    onChange={(e) => setSupPic(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </FormField>
                <FormField label="No. Telepon">
                  <input
                    type="text"
                    value={supPhone}
                    onChange={(e) => setSupPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </FormField>
              </div>
              <FormField label="Alamat Supplier">
                <textarea
                  rows={2}
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </FormField>
              {supError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {supError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSupModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createSupplierMutation.isPending || updateSupplierMutation.isPending}
                  className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {createSupplierMutation.isPending || updateSupplierMutation.isPending
                    ? "Menyimpan..."
                    : "Simpan Supplier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deactivateMaterialTarget !== null}
        title={`Nonaktifkan Bahan ${deactivateMaterialTarget?.material_name ?? ""}?`}
        description="Bahan baku akan disembunyikan dari daftar aktif (soft-delete), namun riwayat BOM dan PO lama tetap aman."
        confirmLabel="Nonaktifkan"
        danger
        loading={deleteMaterialMutation.isPending}
        onConfirm={handleConfirmDeactivateMaterial}
        onClose={() => setDeactivateMaterialTarget(null)}
      />

      <ConfirmDialog
        open={deactivateSupplierTarget !== null}
        title={`Nonaktifkan Supplier ${deactivateSupplierTarget?.supplier_name ?? ""}?`}
        description="Supplier akan disembunyikan dari pilihan PO baru (soft-delete), namun histori PO lama tetap tersimpan."
        confirmLabel="Nonaktifkan"
        danger
        loading={deleteSupplierMutation.isPending}
        onConfirm={handleConfirmDeactivateSupplier}
        onClose={() => setDeactivateSupplierTarget(null)}
      />
    </>
  );
}
