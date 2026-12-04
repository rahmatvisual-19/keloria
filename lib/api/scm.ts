"use client";

import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import { queryKeys } from "./queryKeys";

export function useStockAlertsQuery() {
  return useQuery({
    queryKey: queryKeys.stockAlerts,
    queryFn: () => http.get<{ count: number; items: unknown[] }>("/api/v1/scm/stock-alerts"),
  });
}

export function usePurchaseOrdersQuery() {
  return useQuery({
    queryKey: queryKeys.purchaseOrders,
    queryFn: () => http.get<PaginatedPayload<unknown>>("/api/v1/scm/purchase-orders"),
  });
}

