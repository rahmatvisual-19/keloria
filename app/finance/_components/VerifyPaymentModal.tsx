"use client";

import React, { useEffect, useState } from "react";
import { FileText, Trash2, Upload, X } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";
import { FinanceInvoiceItem, useVerifyInvoiceMutation } from "@/lib/api/finance";
import { formatRupiah } from "@/lib/client/format";
import { toDecimalString } from "@/lib/money";
import { ALLOWED_PROOF_EXT, extractErrorMessage, getTodayWib, MAX_PROOF_BYTES } from "./utils";

interface VerifyPaymentModalProps {
  invoice: FinanceInvoiceItem | null;
  onClose: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
  const [amountPaid, setAmountPaid] = useState(String(remainingNumber));
  const [paymentDate, setPaymentDate] = useState(() => getTodayWib());
  const [payMethod, setPayMethod] = useState("Transfer BCA");
  const [proofNote, setProofNote] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!previewUrl) return;
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const updateProofFile = (file: File | null) => {
    setProofFile(file);
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setProofError(null);
    setSubmitError(null);
    const file = e.target.files?.[0];
    if (!file) {
      updateProofFile(null);
      return;
    }
    if (!ALLOWED_PROOF_EXT.test(file.name)) {
      setProofError("Format berkas harus .jpg, .jpeg, .png, atau .pdf.");
      updateProofFile(null);
      return;
    }
    if (file.size > MAX_PROOF_BYTES) {
      setProofError("Ukuran berkas melebihi batas maksimal 2 MB.");
      updateProofFile(null);
      return;
    }
    updateProofFile(file);
  };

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

    const formData = new FormData();
    formData.append("amount_paid", toDecimalString(numericAmount));
    if (paymentDate) {
      formData.append("payment_date", `${paymentDate}T12:00:00+07:00`);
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

  const isPdf = Boolean(proofFile && /\.pdf$/i.test(proofFile.name));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            Verifikasi Pembayaran {invoice.invoice_number}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
            <p className="text-slate-600">
              Pelanggan: <strong className="text-slate-900">{invoice.order.customer.customer_name}</strong>{" "}
              ({invoice.order.order_number})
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
            hint="Default sesuai sisa tagihan; dapat diubah untuk pembayaran bertahap/parsial."
          >
            <input
              type="number"
              min={1}
              max={remainingNumber}
              step="1"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              required
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Tanggal Bayar" required>
              <input
                type="date"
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
                <option value="Transfer BCA">Transfer BCA</option>
                <option value="Transfer Mandiri">Transfer Mandiri</option>
                <option value="QRIS">QRIS</option>
                <option value="Tunai">Tunai</option>
              </select>
            </FormField>
          </div>

          <FormField
            label="Bukti Pembayaran (.jpg/.jpeg/.png/.pdf, maks 2 MB)"
            required
            error={proofError ?? undefined}
          >
            {!proofFile ? (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-600 transition-colors hover:border-emerald-700 hover:bg-emerald-50/40">
                <Upload className="h-5 w-5 text-slate-400" />
                <span className="font-medium text-slate-700">
                  Klik untuk unggah bukti transfer / struk pembayaran
                </span>
                <span className="text-[11px] text-slate-400">
                  Format JPG, JPEG, PNG, atau PDF (maks. 2 MB)
                </span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50/30">
                <div className="flex items-center justify-between border-b border-emerald-200/80 bg-white px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-emerald-800" />
                    <span className="truncate font-semibold text-slate-900">{proofFile.name}</span>
                    <span className="shrink-0 text-[11px] text-slate-500">
                      ({formatFileSize(proofFile.size)})
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <label className="cursor-pointer rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                      Ganti
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        updateProofFile(null);
                        setProofError("Bukti pembayaran wajib diunggah.");
                      }}
                      aria-label="Hapus bukti pembayaran"
                      className="rounded-md p-1 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {previewUrl && (
                  <div className="bg-slate-100 p-2">
                    {isPdf ? (
                      <iframe
                        src={previewUrl}
                        title="Pratinjau bukti pembayaran PDF"
                        className="h-56 w-full rounded-lg border border-slate-200 bg-white"
                      />
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={previewUrl}
                        alt="Pratinjau bukti pembayaran"
                        className="mx-auto max-h-56 w-auto rounded-lg object-contain"
                      />
                    )}
                  </div>
                )}
              </div>
            )}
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

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={verifyMutation.isPending}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!proofFile || Boolean(proofError) || verifyMutation.isPending}
              className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
            >
              {verifyMutation.isPending ? "Memverifikasi..." : "Konfirmasi Verifikasi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function VerifyPaymentModal({ invoice, onClose }: VerifyPaymentModalProps) {
  if (!invoice) return null;
  return <VerifyPaymentModalBody key={invoice.invoice_id} invoice={invoice} onClose={onClose} />;
}
