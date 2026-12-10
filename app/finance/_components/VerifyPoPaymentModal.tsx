"use client";

import React, { useEffect, useState } from "react";
import { FileText, Trash2, Upload, X } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";
import { FinancePendingPo, useVerifyPoPaymentMutation } from "@/lib/api/finance";
import { formatDate, formatRupiah } from "@/lib/client/format";
import { ALLOWED_PROOF_EXT, extractErrorMessage, getTodayWib, MAX_PROOF_BYTES } from "./utils";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function VerifyPoPaymentModalBody({
  po,
  onClose,
}: {
  po: FinancePendingPo;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const verifyPoMutation = useVerifyPoPaymentMutation();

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
      setProofError("Bukti pembayaran PO wajib diunggah sebelum konfirmasi.");
      return;
    }

    const fd = new FormData();
    if (paymentDate) {
      fd.append("payment_date", `${paymentDate}T12:00:00+07:00`);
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

  const isPdf = proofFile?.type === "application/pdf" || /\.pdf$/i.test(proofFile?.name ?? "");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Verifikasi Pembayaran PO Supplier</h2>
            <p className="text-xs text-slate-500">
              {po.po_number} • {po.supplier.supplier_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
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
                <option value="Transfer BRI">Transfer BRI</option>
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
            error={proofError ?? undefined}
          >
            {!proofFile ? (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-600 transition-colors hover:border-emerald-700 hover:bg-emerald-50/40">
                <Upload className="h-5 w-5 text-slate-400" />
                <span className="font-medium text-slate-700">
                  Klik untuk unggah bukti pembayaran ke supplier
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
                        setProofError("Bukti pembayaran PO wajib diunggah.");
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
                        title="Pratinjau bukti pembayaran PO PDF"
                        className="h-56 w-full rounded-lg border border-slate-200 bg-white"
                      />
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={previewUrl}
                        alt="Pratinjau bukti pembayaran PO"
                        className="mx-auto max-h-56 w-auto rounded-lg object-contain"
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </FormField>

          {submitError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {submitError}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={verifyPoMutation.isPending}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!proofFile || Boolean(proofError) || verifyPoMutation.isPending}
              className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {verifyPoMutation.isPending ? "Memverifikasi..." : "Konfirmasi Pembayaran PO"}
            </button>
          </div>
        </form>
      </div>
    </div>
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
