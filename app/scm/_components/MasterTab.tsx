"use client";

import React, { useState } from "react";
import { Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { ActionMenu, ActionMenuItem } from "@/components/ui/ActionMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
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
import { INDONESIAN_PHONE_MAX_DIGITS, validateIndonesianPhone } from "@/lib/phone";
import { extractErrorMessage } from "./utils";

const MATERIAL_UNIT_OPTIONS = ["kg", "gram", "liter", "ml", "pcs", "pack", "sak", "dus"];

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

  const materialUnitOptions = MATERIAL_UNIT_OPTIONS.includes(matUnit)
    ? MATERIAL_UNIT_OPTIONS
    : [matUnit, ...MATERIAL_UNIT_OPTIONS];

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

  const handleReactivateMaterial = async (mat: ScmMaterial) => {
    try {
      await updateMaterialMutation.mutateAsync({
        materialId: mat.material_id,
        payload: { is_active: true },
      });
      showToast(`Bahan baku ${mat.material_name} diaktifkan kembali`);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal mengaktifkan kembali bahan baku."), "error");
    }
  };

  const openSupplierModal = (sup?: ScmSupplier) => {
    setSupError(null);
    if (sup) {
      setEditingSupplier(sup);
      setSupName(sup.supplier_name);
      setSupPic(sup.contact_person ?? "");
      setSupPhone((sup.phone ?? "").replace(/\D/g, ""));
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
    const phoneErr = validateIndonesianPhone(supPhone, false);
    if (phoneErr) {
      setSupError(phoneErr);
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

  const handleReactivateSupplier = async (sup: ScmSupplier) => {
    try {
      await updateSupplierMutation.mutateAsync({
        supplierId: sup.supplier_id,
        payload: { is_active: true },
      });
      showToast(`Supplier ${sup.supplier_name} diaktifkan kembali`);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal mengaktifkan kembali supplier."), "error");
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
              Belum ada bahan baku. Klik &apos;Tambah Bahan&apos; untuk memulai.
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
                if (canDeleteScm && m.is_active) {
                  items.push({
                    label: "Nonaktifkan Bahan",
                    icon: <Trash2 className="h-3.5 w-3.5" />,
                    variant: "danger",
                    onClick: () => setDeactivateMaterialTarget(m),
                  });
                } else if (canEditScm && !m.is_active) {
                  items.push({
                    label: "Aktifkan Kembali",
                    icon: <RotateCcw className="h-3.5 w-3.5" />,
                    variant: "primary",
                    disabled: updateMaterialMutation.isPending,
                    onClick: () => handleReactivateMaterial(m),
                  });
                }
                return (
                  <div
                    key={m.material_id}
                    className={`flex items-center justify-between gap-3 py-2.5 ${
                      m.is_active ? "" : "opacity-70"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-slate-900">{m.material_name}</p>
                        <StatusBadge status={m.is_active ? "Aktif" : "Nonaktif"} />
                      </div>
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
              Belum ada supplier. Klik &apos;Tambah Supplier&apos; untuk memulai.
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
                if (canDeleteScm && s.is_active) {
                  items.push({
                    label: "Nonaktifkan Supplier",
                    icon: <Trash2 className="h-3.5 w-3.5" />,
                    variant: "danger",
                    onClick: () => setDeactivateSupplierTarget(s),
                  });
                } else if (canEditScm && !s.is_active) {
                  items.push({
                    label: "Aktifkan Kembali",
                    icon: <RotateCcw className="h-3.5 w-3.5" />,
                    variant: "primary",
                    disabled: updateSupplierMutation.isPending,
                    onClick: () => handleReactivateSupplier(s),
                  });
                }
                return (
                  <div
                    key={s.supplier_id}
                    className={`flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs ${
                      s.is_active ? "" : "opacity-70"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-900">{s.supplier_name}</p>
                        <StatusBadge status={s.is_active ? "Aktif" : "Nonaktif"} />
                      </div>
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
      <Modal
        open={matModalOpen}
        onClose={() => setMatModalOpen(false)}
        title={editingMaterial ? "Edit Bahan Baku" : "Tambah Bahan Baku Baru"}
        size="md"
        preventClose={createMaterialMutation.isPending || updateMaterialMutation.isPending}
      >
        <form onSubmit={handleSaveMaterial} className="space-y-4">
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Satuan" required>
              <select
                value={matUnit}
                onChange={(e) => setMatUnit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                required
              >
                {materialUnitOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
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
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
            <LoadingButton
              variant="secondary"
              onClick={() => setMatModalOpen(false)}
              disabled={createMaterialMutation.isPending || updateMaterialMutation.isPending}
              className="w-full sm:w-auto"
            >
              Batal
            </LoadingButton>
            <LoadingButton
              type="submit"
              variant="primary"
              loading={createMaterialMutation.isPending || updateMaterialMutation.isPending}
              loadingText="Menyimpan..."
              className="w-full sm:w-auto"
            >
              Simpan Bahan
            </LoadingButton>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah / Edit Supplier */}
      <Modal
        open={supModalOpen}
        onClose={() => setSupModalOpen(false)}
        title={editingSupplier ? "Edit Data Supplier" : "Tambah Supplier Baru"}
        size="md"
        preventClose={createSupplierMutation.isPending || updateSupplierMutation.isPending}
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Kontak PIC">
              <input
                type="text"
                value={supPic}
                onChange={(e) => setSupPic(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField
              label="No. Telepon"
              hint="Format Indonesia: 08xx (10–13 digit) atau 628xx (11–14 digit)."
              error={supPhone.trim() ? (validateIndonesianPhone(supPhone, false) ?? undefined) : undefined}
            >
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={INDONESIAN_PHONE_MAX_DIGITS}
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value.replace(/\D/g, ""))}
                placeholder="Contoh: 081234567890"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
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
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
            <LoadingButton
              variant="secondary"
              onClick={() => setSupModalOpen(false)}
              disabled={createSupplierMutation.isPending || updateSupplierMutation.isPending}
              className="w-full sm:w-auto"
            >
              Batal
            </LoadingButton>
            <LoadingButton
              type="submit"
              variant="primary"
              loading={createSupplierMutation.isPending || updateSupplierMutation.isPending}
              loadingText="Menyimpan..."
              className="w-full sm:w-auto"
            >
              Simpan Supplier
            </LoadingButton>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deactivateMaterialTarget !== null}
        title={`Nonaktifkan Bahan ${deactivateMaterialTarget?.material_name ?? ""}?`}
        description="Bahan baku ini tidak akan muncul di pilihan BOM dan PO baru, tetapi riwayat BOM dan PO sebelumnya tetap tersimpan."
        confirmLabel="Nonaktifkan"
        danger
        loading={deleteMaterialMutation.isPending}
        onConfirm={handleConfirmDeactivateMaterial}
        onClose={() => setDeactivateMaterialTarget(null)}
      />

      <ConfirmDialog
        open={deactivateSupplierTarget !== null}
        title={`Nonaktifkan Supplier ${deactivateSupplierTarget?.supplier_name ?? ""}?`}
        description="Supplier ini tidak akan muncul di pilihan PO baru, tetapi riwayat PO sebelumnya tetap tersimpan."
        confirmLabel="Nonaktifkan"
        danger
        loading={deleteSupplierMutation.isPending}
        onConfirm={handleConfirmDeactivateSupplier}
        onClose={() => setDeactivateSupplierTarget(null)}
      />
    </>
  );
}
