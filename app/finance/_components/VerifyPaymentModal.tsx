"use client";

import React, { useEffect, useState } from "react";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { FinanceInvoiceItem, useVerifyInvoiceMutation } from "@/lib/api/finance";
import { formatRupiah } from "@/lib/client/format";
import { toDecimalString } from "@/lib/money";
import { extractErrorMessage, getTodayWib } from "./utils";

interface VerifyPaymentModalProps {
  invoice: FinanceInvoiceItem | null;
  onClose: () => void;
}

function VerifyPaymentModalBody({
  invoice,
  onClose,
}: {
  invoice: FinanceInvoiceItem;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const verifyMutation = useVerifyInvoiceMutation();

  const remainingNumber = Math.max(0, Number(invoice.remaining_amount));
  const amountPaid = String(remainingNumber);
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
      setProofError("Bukti pembayaran wajib diunggah sebelum konfirmasi verifikasi.");
      return;
    }

    const numericAmount = Number(amountPaid);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setSubmitError("Nominal pembayaran harus lebih dari 0.");
      return;
    }
    if (numericAmount > remainingNumber) {
      setSubmitError(
        `Nominal tidak boleh melebihi sisa tagihan (${formatRupiah(invoice.remaining_amount)}).`,
      );
      return;
    }

    if (minDate && paymentDate && paymentDate < minDate) {
      setSubmitError("Tanggal pembayaran tidak boleh sebelum hari ini.");
      return;
    }

    const formData = new FormData();
    formData.append("amount_paid", toDecimalString(numericAmount));
    if (paymentDate) {
      const isoDate =
        paymentDate === getTodayWib()
          ? new Date().toISOString()
          : `${paymentDate}T12:00:00+07:00`;
      formData.append("payment_date", isoDate);
    }
    formData.append("payment_method", payMethod);
    if (proofNote.trim()) {
      formData.append("proof_note", proofNote.trim());
    }
    formData.append("proof_file", proofFile);

    try {
      const res = await verifyMutation.mutateAsync({
        invoiceId: invoice.invoice_id,
        payload: formData,
      });

      const detailMsg =
        res.invoice_status === "DP_Terbayar"
          ? `Status order ${invoice.order.order_number} otomatis berubah menjadi DP Lunas.`
          : res.invoice_status === "Lunas"
            ? res.order_status === "Packing"
              ? `Invoice Lunas; order B2C ${invoice.order.order_number} otomatis masuk antrean Packing.`
              : `Invoice ${invoice.invoice_number} berstatus Lunas; pengiriman kini diizinkan.`
            : `Pembayaran parsial tercatat. Sisa tagihan: ${formatRupiah(res.remaining_after)}.`;

      showToast(`Pembayaran ${invoice.invoice_number} terverifikasi`, "success", detailMsg);
      onClose();
    } catch (err) {
      setSubmitError(extractErrorMessage(err, "Gagal memverifikasi pembayaran."));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Verifikasi Pembayaran ${invoice.invoice_number}`}
      size="lg"
      preventClose={verifyMutation.isPending}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
          <p className="text-slate-600">
            Pelanggan:{" "}
            <strong className="text-slate-900">{invoice.order.customer.customer_name}</strong> (
            {invoice.order.order_number})
          </p>
          <div className="flex justify-between pt-1">
            <span className="text-slate-500">Total Tagihan:</span>
            <span className="font-semibold text-slate-800 tabular-nums">
              {formatRupiah(invoice.total_billed)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Sudah Dibayar:</span>
            <span className="font-semibold text-emerald-800 tabular-nums">
              {formatRupiah(invoice.amount_paid)}
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1 text-sm">
            <span className="font-semibold text-slate-700">Sisa Tagihan:</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatRupiah(invoice.remaining_amount)}
            </span>
          </div>
        </div>

        <FormField
          label="Nominal Dibayar (Rp)"
          required
          hint="Nominal dikunci otomatis sesuai sisa tagihan invoice."
        >
          <input
            type="number"
            min={1}
            max={remainingNumber}
            step="1"
            value={amountPaid}
            readOnly
            aria-readonly="true"
            className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-700 tabular-nums"
            required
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

        <FormField label="Bukti Pembayaran (.jpg/.jpeg/.png/.pdf, maks 2 MB)" required>
          <FileDropzone
            file={proofFile}
            onFileChange={(f) => {
              setProofFile(f);
              setSubmitError(null);
            }}
            error={proofError}
            onError={setProofError}
            disabled={verifyMutation.isPending}
          />
        </FormField>

        <FormField label="Catatan Verifikasi">
          <input
            type="text"
            value={proofNote}
            onChange={(e) => setProofNote(e.target.value)}
            placeholder="Contoh: Mutasi masuk pukul 10:15 WIB"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </FormField>

        {submitError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {submitError}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
          <LoadingButton
            variant="secondary"
            onClick={onClose}
            disabled={verifyMutation.isPending}
            className="w-full sm:w-auto"
          >
            Batal
          </LoadingButton>
          <LoadingButton
            type="submit"
            variant="primary"
            loading={verifyMutation.isPending}
            loadingText="Mengunggah & memverifikasi..."
            disabled={!proofFile || Boolean(proofError)}
            className="w-full sm:w-auto"
          >
            Konfirmasi Verifikasi
          </LoadingButton>
        </div>
      </form>
    </Modal>
  );
}

export function VerifyPaymentModal({ invoice, onClose }: VerifyPaymentModalProps) {
  if (!invoice) return null;
  return <VerifyPaymentModalBody key={invoice.invoice_id} invoice={invoice} onClose={onClose} />;
}
