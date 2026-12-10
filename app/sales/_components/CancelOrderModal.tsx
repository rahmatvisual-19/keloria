"use client";

import React, { useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { SalesOrderListItem, useCancelOrderMutation } from "@/lib/api/sales";
import { extractErrorMessage } from "./utils";

interface CancelOrderModalProps {
  order: SalesOrderListItem | null;
  onClose: () => void;
}

export function CancelOrderModal({ order, onClose }: CancelOrderModalProps) {
  const { showToast } = useToast();
  const cancelOrderMutation = useCancelOrderMutation();
  const [reason, setReason] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || reason.trim().length < 3) return;

    try {
      const res = await cancelOrderMutation.mutateAsync({
        orderId: order.order_id,
        reason: reason.trim(),
      });
      showToast(
        `Pesanan ${res.order_number} dibatalkan`,
        "info",
        res.stock_restored
          ? "Stok online produk telah dikembalikan secara otomatis."
          : undefined,
      );
      setReason("");
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal membatalkan pesanan."), "error");
    }
  };

  return (
    <Modal
      open={order !== null}
      onClose={onClose}
      title={order ? `Batalkan Pesanan ${order.order_number}?` : ""}
      size="md"
      preventClose={cancelOrderMutation.isPending}
    >
      {order && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs leading-relaxed text-slate-600">
            {order.order_channel === "Online"
              ? "Karena ini pesanan B2C (Online) dan belum dikirim, stok online akan dikembalikan secara otomatis."
              : "Pesanan B2B yang dibatalkan akan dicatat pada riwayat status dan tidak dapat diproses lebih lanjut."}
          </p>
          <FormField label="Alasan Pembatalan" required>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Pembeli membatalkan pesanan sebelum DP dibayar"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              minLength={3}
              required
            />
          </FormField>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
            <LoadingButton
              variant="secondary"
              onClick={onClose}
              disabled={cancelOrderMutation.isPending}
              className="w-full sm:w-auto"
            >
              Tutup
            </LoadingButton>
            <LoadingButton
              type="submit"
              variant="danger"
              loading={cancelOrderMutation.isPending}
              loadingText="Memproses..."
              className="w-full sm:w-auto"
            >
              Konfirmasi Batalkan
            </LoadingButton>
          </div>
        </form>
      )}
    </Modal>
  );
}
