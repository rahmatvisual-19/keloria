"use client";

import React from "react";
import { CheckCircle2, Copy, ExternalLink, MessageCircle, AlertTriangle } from "lucide-react";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { WhatsAppPreparedResult } from "@/lib/api/whatsapp";
import { formatDateTime } from "@/lib/client/format";

interface WhatsAppPreviewModalProps {
  data: WhatsAppPreparedResult | null;
  title?: string;
  actionLabel?: string;
  onClose: () => void;
}

export function WhatsAppPreviewModal({
  data,
  title = "Kirim Pesan WhatsApp Bisnis Keloria",
  actionLabel = "Buka WhatsApp & Kirim",
  onClose,
}: WhatsAppPreviewModalProps) {
  const { showToast } = useToast();

  const handleCopyMessage = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.message_text);
      showToast("Teks pesan WA disalin ke clipboard", "info");
    } catch {
      showToast("Gagal menyalin teks pesan", "error");
    }
  };

  return (
    <Modal
      open={data !== null}
      onClose={onClose}
      size="lg"
      title={
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-emerald-700" />
          <span>{title}</span>
        </div>
      }
      subtitle={
        data
          ? `Tujuan: ${data.recipient_name} (+${data.recipient_phone}) • ${formatDateTime(data.created_at)}`
          : undefined
      }
      footer={
        data ? (
          <>
            <LoadingButton
              variant="secondary"
              size="sm"
              icon={<Copy className="h-3.5 w-3.5" />}
              onClick={handleCopyMessage}
              className="w-full sm:w-auto"
            >
              Salin Pesan
            </LoadingButton>
            <a
              href={data.wa_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 sm:w-auto"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>{actionLabel}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <LoadingButton
              variant="secondary"
              size="sm"
              onClick={onClose}
              className="w-full sm:w-auto"
            >
              Tutup
            </LoadingButton>
          </>
        ) : undefined
      }
    >
      {data && (
        <div className="space-y-3.5">
          {data.delivery_status === "SENT" ? (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <p className="font-semibold">Terkirim Otomatis via WA Gateway</p>
                <p className="mt-0.5 text-emerald-800">
                  Pesan telah dikirim otomatis oleh server. Anda tetap dapat membuka WhatsApp secara
                  manual bila perlu follow-up.
                </p>
              </div>
            </div>
          ) : data.delivery_status === "FAILED" ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">Pengiriman Otomatis Gateway Gagal</p>
                <p className="mt-0.5 text-amber-800">
                  Klik tombol <strong>{actionLabel}</strong> di bawah untuk mengirim pesan secara
                  langsung lewat WhatsApp Bisnis (Rp 0).
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
              Mode <strong>WhatsApp Bisnis Gratis (1-Klik)</strong>: klik{" "}
              <strong>{actionLabel}</strong> untuk membuka chat dengan teks template yang sudah
              terisi otomatis — tinggal tekan <em>Send</em>.
            </div>
          )}

          <div className="rounded-xl border border-emerald-200 bg-[#e7ffdb]/60 p-4 text-xs leading-relaxed whitespace-pre-wrap text-slate-800">
            {data.message_text}
          </div>
        </div>
      )}
    </Modal>
  );
}
