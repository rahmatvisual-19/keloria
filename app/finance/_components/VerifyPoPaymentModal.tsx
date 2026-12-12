"use client";

import React, { useEffect, useState } from "react";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { FinancePendingPo, useVerifyPoPaymentMutation } from "@/lib/api/finance";
import { formatDate, formatRupiah } from "@/lib/client/format";
import { extractErrorMessage, getTodayWib } from "./utils";

function VerifyPoPaymentModalBody({
  po,
  onClose,
}: {
  po: FinancePendingPo;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const verifyPoMutation = useVerifyPoPaymentMutation();

  const [minDate, setMinDate] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [payMethod, setPayMethod] = useState("Transfer Bank");

  useEffect(() => {
    const id = window.setTimeout(() => {
      const today = getTodayWib();
      setMinDate(today);
      setPaymentDate((prev) => prev || today);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);
  const [proofNote, setProofNote] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (proofError) return;

    if (!proofFile) {
      setProofError("Bukti pembayaran PO wajib diunggah sebelum konfirmasi.");
      return;
    }

    if (minDate && paymentDate && paymentDate < minDate) {
      setSubmitError("Tanggal pembayaran tidak boleh sebelum hari ini.");
      return;
    }

    const fd = new FormData();
    if (paymentDate) {
      const isoDate =
        paymentDate === getTodayWib()
          ? new Date().toISOString()
          : `${paymentDate}T12:00:00+07:00`;
      fd.append("payment_date", isoDate);
    }
    fd.append("payment_method", payMethod);
    if (proofNote.trim()) fd.append("proof_note", proofNote.trim());
    fd.append("proof_file", proofFile);

    try {
      const res = await verifyPoMutation.mutateAsync({
        poId: po.po_id,
        formData: fd,
      });

      onClose();
      showToast(
        `Pembayaran ${res.po_number} terverifikasi`,
        "success",
        `Biaya Rp ${formatRupiah(res.amount)} tercatat & PO kini dapat diterima oleh SCM.`,
      );
    } catch (err) {
      setSubmitError(extractErrorMessage(err, "Gagal memverifikasi pembayaran PO."));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      preventClose={verifyPoMutation.isPending}
      title="Verifikasi Pembayaran PO Supplier"
      subtitle={`${po.po_number} • ${po.supplier.supplier_name}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5 rounded-lg bg-slate-50 p-3.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Tanggal PO:</span>
            <span className="font-medium text-slate-800">{formatDate(po.po_date)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Rujukan Order B2B:</span>
            <span className="font-semibold text-emerald-900">
              {po.order.order_number} ({po.order.customer.customer_name})
            </span>
          </div>
          <div className="border-t border-slate-200 pt-1.5">
            <p className="text-slate-500">Item Bahan Baku:</p>
            <p className="mt-0.5 font-medium text-slate-800">
              {po.items.map((it) => `${it.material_name} (${it.qty_ordered} ${it.unit})`).join(", ")}
            </p>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm">
            <span className="font-semibold text-slate-700">Total Pembayaran PO:</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatRupiah(po.total_cost)}
            </span>
          </div>
        </div>

        <FormField
          label="Nominal Dibayar (Rp)"
          required
          hint="Nominal dikunci otomatis sesuai total nilai PO Supplier."
        >
          <input
            type="text"
            value={formatRupiah(po.total_cost)}
            readOnly
            aria-readonly="true"
            className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 tabular-nums"
          />
        </FormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Tanggal Bayar" required>
            <input
              type="date"
              min={minDate || undefined}
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </FormField>

          <FormField label="Metode Pembayaran" required>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="QRIS">QRIS</option>
              <option value="Tunai">Tunai</option>
            </select>
          </FormField>
        </div>

        <FormField label="Catatan Pembayaran (Opsional)">
          <input
            type="text"
            value={proofNote}
            onChange={(e) => setProofNote(e.target.value)}
            placeholder="Contoh: Transfer ke rekening supplier a.n. PT Tani Kelor"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </FormField>

        <FormField
          label="Unggah Bukti Pembayaran"
          required
          hint="Wajib unggah bukti transfer/struk (.jpg, .jpeg, .png, atau .pdf, maks. 2 MB)."
        >
          <FileDropzone
            file={proofFile}
            onFileChange={(f) => {
              setProofFile(f);
              setSubmitError(null);
            }}
            error={proofError}
            onError={setProofError}
            disabled={verifyPoMutation.isPending}
          />
        </FormField>

        {submitError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {submitError}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <LoadingButton
            variant="secondary"
            onClick={onClose}
            disabled={verifyPoMutation.isPending}
            className="w-full sm:w-auto"
          >
            Batal
          </LoadingButton>
          <LoadingButton
            type="submit"
            variant="primary"
            loading={verifyPoMutation.isPending}
            loadingText="Mengunggah & memverifikasi..."
            disabled={!proofFile || Boolean(proofError)}
            className="w-full sm:w-auto"
          >
            Konfirmasi Pembayaran PO
          </LoadingButton>
        </div>
      </form>
    </Modal>
  );
}

export function VerifyPoPaymentModal({
  po,
  onClose,
}: {
  po: FinancePendingPo | null;
  onClose: () => void;
}) {
  if (!po) return null;
  return <VerifyPoPaymentModalBody key={po.po_id} po={po} onClose={onClose} />;
}
