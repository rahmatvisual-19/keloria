"use client";

import React from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { HttpClientError } from "@/lib/client/http";

export const MAX_PROOF_BYTES = 2 * 1024 * 1024; // 2 MB
export const ALLOWED_PROOF_EXT = /\.(jpg|jpeg|png|pdf)$/i;

export function formatExpenseCategoryLabel(category: string): string {
  if (category === "Pembelian_Supplier") return "Pembelian Supplier";
  return category;
}

export function getCurrentMonthWib(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "12";
  return `${y}-${m}`;
}

export function getTodayWib(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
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
