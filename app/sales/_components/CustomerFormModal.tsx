"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";
import {
  SalesCustomer,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
} from "@/lib/api/sales";
import { CustomerType } from "@/lib/types/domain";
import { extractErrorMessage } from "./utils";

interface CustomerFormModalProps {
  open: boolean;
  editingCustomer: SalesCustomer | null;
  onClose: () => void;
}

function CustomerFormModalBody({
  editingCustomer,
  onClose,
}: Omit<CustomerFormModalProps, "open">) {
  const { showToast } = useToast();
  const createCustomerMutation = useCreateCustomerMutation();
  const updateCustomerMutation = useUpdateCustomerMutation();

  const [custName, setCustName] = useState(editingCustomer?.customer_name ?? "");
  const [custType, setCustType] = useState<CustomerType>(editingCustomer?.customer_type ?? "B2B");
  const [custPhone, setCustPhone] = useState(editingCustomer?.default_phone ?? "");
  const [custAddress, setCustAddress] = useState(editingCustomer?.default_address ?? "");
  const [custError, setCustError] = useState<string | null>(null);

  const isSaving = createCustomerMutation.isPending || updateCustomerMutation.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustError(null);
    if (custName.trim().length < 2) {
      setCustError("Nama pelanggan minimal 2 karakter.");
      return;
    }

    const payload = {
      customer_name: custName.trim(),
      customer_type: custType,
      default_phone: custPhone.trim() || null,
      default_address: custAddress.trim() || null,
    };

    try {
      if (editingCustomer) {
        await updateCustomerMutation.mutateAsync({
          customerId: editingCustomer.customer_id,
          payload,
        });
        showToast(`Pelanggan ${payload.customer_name} diperbarui`);
      } else {
        await createCustomerMutation.mutateAsync(payload);
        showToast(`Pelanggan ${payload.customer_name} berhasil ditambahkan`);
      }
      onClose();
    } catch (err) {
      setCustError(extractErrorMessage(err, "Gagal menyimpan data pelanggan."));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            {editingCustomer ? "Edit Pelanggan" : "Tambah Pelanggan Baru"}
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
          <FormField label="Nama Pelanggan / Perusahaan" required>
            <input
              type="text"
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </FormField>
          <FormField label="Tipe Pelanggan" required>
            <select
              value={custType}
              onChange={(e) => setCustType(e.target.value as CustomerType)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="B2B">Mitra B2B</option>
              <option value="B2C">Retail (B2C)</option>
            </select>
          </FormField>
          <FormField label="Nomor Telepon">
            <input
              type="text"
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </FormField>
          <FormField label="Alamat Default">
            <textarea
              rows={2}
              value={custAddress}
              onChange={(e) => setCustAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </FormField>

          {custError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {custError}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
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
              {isSaving ? "Menyimpan..." : "Simpan Pelanggan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CustomerFormModal(props: CustomerFormModalProps) {
  if (!props.open) return null;
  const key = props.editingCustomer
    ? `edit-${props.editingCustomer.customer_id}`
    : "create-customer";
  return <CustomerFormModalBody key={key} {...props} />;
}
