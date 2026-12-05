"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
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

  if (!order) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            Batalkan Pesanan {order.order_number}?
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
          <p className="text-xs text-slate-600">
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
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={cancelOrderMutation.isPending}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={cancelOrderMutation.isPending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {cancelOrderMutation.isPending ? "Memproses..." : "Konfirmasi Batalkan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
