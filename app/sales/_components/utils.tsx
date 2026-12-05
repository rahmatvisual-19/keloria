"use client";

import React from "react";
import { Skeleton } from "@/components/ui/Skeleton";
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

export function TableLoadingState({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      {Array.from({ length: rows }).map((_, idx) => (
        <Skeleton key={idx} className="h-9 w-full" />
      ))}
    </div>
  );
}
