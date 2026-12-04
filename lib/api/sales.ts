"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import { queryKeys } from "./queryKeys";

export function useProductsQuery(search = "") {
  const qs = search ? `?search=${encodeURIComponent(search)}` : "";
  return useQuery({
    queryKey: [...queryKeys.products, search],
    queryFn: () => http.get<PaginatedPayload<unknown>>(`/api/v1/sales/products${qs}`),
  });
}

export function useCustomersQuery(search = "") {
  const qs = search ? `?search=${encodeURIComponent(search)}` : "";
  return useQuery({
    queryKey: [...queryKeys.customers, search],
    queryFn: () => http.get<PaginatedPayload<unknown>>(`/api/v1/sales/customers${qs}`),
  });
}

export function useOrdersQuery(params?: { channel?: string; status?: string; search?: string }) {
  const sp = new URLSearchParams();
  if (params?.channel) sp.set("order_channel", params.channel);
  if (params?.status) sp.set("order_status", params.status);
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString() ? `?${sp.toString()}` : "";

  return useQuery({
    queryKey: [...queryKeys.orders, params],
    queryFn: () => http.get<PaginatedPayload<unknown>>(`/api/v1/sales/orders${qs}`),
  });
}

export function useCreateOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      http.post<unknown>("/api/v1/sales/orders", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.orders });
      qc.invalidateQueries({ queryKey: queryKeys.invoices });
      qc.invalidateQueries({ queryKey: queryKeys.products });
      qc.invalidateQueries({ queryKey: queryKeys.stockAlerts });
    },
  });
}

export function useSalesDashboardQuery(months = 6, enabled = true) {
  return useQuery({
    queryKey: queryKeys.salesDashboard(months),
    queryFn: () => http.get<unknown>(`/api/v1/sales/dashboard?months=${months}`),
    enabled,
  });
}

