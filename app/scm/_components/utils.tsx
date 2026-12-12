"use client";

import { HttpClientError } from "@/lib/client/http";
import { ScmOrder } from "@/lib/api/scm";
import { B2B_STATUS_FLOW, B2C_STATUS_FLOW, OrderStatus } from "@/lib/types/domain";
import { isEligibleBomOrderStatus } from "@/modules/scm/rules";

export type AdvanceTargetStatus =
  | "Produksi"
  | "Packing"
  | "Karantina"
  | "Siap_Kirim"
  | "Dikirim"
  | "Selesai";

export function getNextAllowedStatus(order: ScmOrder): AdvanceTargetStatus | null {
  const flow = order.order_channel === "PO_Besar" ? B2B_STATUS_FLOW : B2C_STATUS_FLOW;
  const idx = flow.indexOf(order.order_status);
  if (idx === -1 || idx >= flow.length - 1) return null;
  const next = flow[idx + 1];
  if (
    next === "Produksi" ||
    next === "Packing" ||
    next === "Karantina" ||
    next === "Siap_Kirim" ||
    next === "Dikirim" ||
    next === "Selesai"
  ) {
    return next;
  }
  return null;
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

export function isEligibleBomOrder(orderStatus: OrderStatus): boolean {
  return isEligibleBomOrderStatus(orderStatus);
}
