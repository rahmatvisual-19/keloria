"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import {
  FinanceInvoiceItem,
  useVerifyInvoiceMutation,
  VerifyPaymentResult,
} from "@/lib/api/finance";
import { usePrepareWhatsAppMutation, WhatsAppPreparedResult } from "@/lib/api/whatsapp";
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
  const prepareWaMutation = usePrepareWhatsAppMutation();

  const [verifiedSummary, setVerifiedSummary] = useState<{
    result: VerifyPaymentResult;
    detailMsg: string;
  } | null>(null);
  const [waPreview, setWaPreview] = useState<WhatsAppPreparedResult | null>(null);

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

      showToast(
        `Pembayaran ${invoice.invoice_number} terverifikasi`,
        "success",
        res.wa_notification?.delivery_status === "SENT"
          ? `${detailMsg} Konfirmasi WA otomatis terkirim ke pelanggan.`
          : detailMsg,
      );

      if (res.wa_notification?.delivery_status === "SENT") {
        onClose();
      } else {
        setVerifiedSummary({ result: res, detailMsg });
      }
    } catch (err) {
      setSubmitError(extractErrorMessage(err, "Gagal memverifikasi pembayaran."));
    }
  };

  const handlePreparePaymentWa = async () => {
    try {
      const prepared = await prepareWaMutation.mutateAsync({
        event_type: "PAYMENT_VERIFIED",
        order_id: invoice.order_id,
        invoice_id: invoice.invoice_id,
      });
      setWaPreview(prepared);
      if (prepared.delivery_status === "SENT") {
        showToast("Konfirmasi pembayaran terkirim otomatis via WhatsApp Gateway", "success");
      }
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal menyiapkan pesan WhatsApp."), "error");
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={
        verifiedSummary
          ? `Pembayaran ${invoice.invoice_number} Terverifikasi`
          : `Verifikasi Pembayaran ${invoice.invoice_number}`
      }
      size="lg"
      preventClose={verifyMutation.isPending || prepareWaMutation.isPending}
    >
      {verifiedSummary ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-emerald-950">
                Pembayaran berhasil diverifikasi!
              </p>
              <p>{verifiedSummary.detailMsg}</p>
              <p className="text-emerald-800">
                Kirim konfirmasi pembayaran ke{" "}
                <strong>{invoice.order.customer.customer_name}</strong> melalui WhatsApp Bisnis
                Keloria.
              </p>
            </div>
          </div>

          {!waPreview ? (
            <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
              <LoadingButton
                variant="secondary"
                onClick={onClose}
                disabled={prepareWaMutation.isPending}
                className="w-full sm:w-auto"
              >
                Tutup
              </LoadingButton>
              <LoadingButton
                type="button"
                variant="primary"
                icon={<MessageCircle className="h-4 w-4" />}
                loading={prepareWaMutation.isPending}
                loadingText="Menyiapkan pesan WA..."
                onClick={handlePreparePaymentWa}
                className="w-full sm:w-auto"
              >
                Kirim Konfirmasi Bayar via WA
              </LoadingButton>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  Tujuan: <strong className="text-slate-900">{waPreview.recipient_name}</strong> (+
                  {waPreview.recipient_phone})
                </span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                  {waPreview.delivery_status === "SENT"
                    ? "Terkirim Otomatis"
                    : "Siap Kirim via WA Bisnis"}
                </span>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-[#e7ffdb]/60 p-4 text-xs leading-relaxed whitespace-pre-wrap text-slate-800">
                {waPreview.message_text}
              </div>
              <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
                <LoadingButton
                  variant="secondary"
                  icon={<Copy className="h-3.5 w-3.5" />}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(waPreview.message_text);
                      showToast("Teks pesan WA disalin", "info");
                    } catch {
                      showToast("Gagal menyalin pesan", "error");
                    }
                  }}
                  className="w-full sm:w-auto"
                >
                  Salin Pesan
                </LoadingButton>
                <a
                  href={waPreview.wa_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 sm:w-auto"
                >
                  <MessageCircle className="h-4 w-4" />
                  Buka WhatsApp &amp; Kirim
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <LoadingButton variant="secondary" onClick={onClose} className="w-full sm:w-auto">
                  Selesai
                </LoadingButton>
              </div>
            </div>
          )}
        </div>
      ) : (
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
      )}
    </Modal>
  );
}

export function VerifyPaymentModal({ invoice, onClose }: VerifyPaymentModalProps) {
  if (!invoice) return null;
  return <VerifyPaymentModalBody key={invoice.invoice_id} invoice={invoice} onClose={onClose} />;
}
