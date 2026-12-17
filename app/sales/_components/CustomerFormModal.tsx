"use client";

import React, { useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import {
  SalesCustomer,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
} from "@/lib/api/sales";
import { INDONESIAN_PHONE_MAX_DIGITS, validateIndonesianPhone } from "@/lib/phone";
import { CustomerType } from "@/lib/types/domain";
import { extractErrorMessage } from "./utils";

interface CustomerFormModalProps {
  open: boolean;
  editingCustomer: SalesCustomer | null;
  onClose: () => void;
}

function CustomerFormModalBody({
  open,
  editingCustomer,
  onClose,
}: CustomerFormModalProps) {
  const { showToast } = useToast();
  const createCustomerMutation = useCreateCustomerMutation();
  const updateCustomerMutation = useUpdateCustomerMutation();

  const [custName, setCustName] = useState(editingCustomer?.customer_name ?? "");
  const [custType, setCustType] = useState<CustomerType>(editingCustomer?.customer_type ?? "B2B");
  const [custPhone, setCustPhone] = useState(
    (editingCustomer?.default_phone ?? "").replace(/\D/g, ""),
  );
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
    const phoneErr = validateIndonesianPhone(custPhone, false);
    if (phoneErr) {
      setCustError(phoneErr);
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
    <Modal
      open={open}
      onClose={onClose}
      title={editingCustomer ? "Edit Pelanggan" : "Tambah Pelanggan Baru"}
      size="md"
      preventClose={isSaving}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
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
        <FormField
          label="Nomor Telepon"
          hint="Format Indonesia: 08xx (10–13 digit) atau 628xx (11–14 digit)."
          error={custPhone.trim() ? (validateIndonesianPhone(custPhone, false) ?? undefined) : undefined}
        >
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={INDONESIAN_PHONE_MAX_DIGITS}
            value={custPhone}
            onChange={(e) => setCustPhone(e.target.value.replace(/\D/g, ""))}
            placeholder="Contoh: 081234567890"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
          />
        </FormField>
        <FormField label="Alamat">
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

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
          <LoadingButton
            variant="secondary"
            onClick={onClose}
            disabled={isSaving}
            className="w-full sm:w-auto"
          >
            Batal
          </LoadingButton>
          <LoadingButton
            type="submit"
            variant="primary"
            loading={isSaving}
            loadingText="Menyimpan..."
            className="w-full sm:w-auto"
          >
            Simpan Pelanggan
          </LoadingButton>
        </div>
      </form>
    </Modal>
  );
}

export function CustomerFormModal(props: CustomerFormModalProps) {
  if (!props.open) return null;
  const key = props.editingCustomer
    ? `edit-${props.editingCustomer.customer_id}`
    : "create-customer";
  return <CustomerFormModalBody key={key} {...props} />;
}
