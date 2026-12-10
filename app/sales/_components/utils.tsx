"use client";

import { HttpClientError } from "@/lib/client/http";
import { OrderStatus } from "@/lib/types/domain";

export const NON_CANCELLABLE = new Set<OrderStatus>(["Dikirim", "Selesai", "Dibatalkan"]);

export function formatChannelLabel(channel: string): string {
  return channel === "PO_Besar" || channel === "PO Besar" ? "PO Besar" : "Online";
}

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof HttpClientError) {
    if (err.errors) {
      const firstFieldErr = Object.values(err.errors).flat()[0];
      if (firstFieldErr) return firstFieldErr;
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
