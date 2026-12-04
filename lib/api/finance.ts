"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import { queryKeys } from "./queryKeys";

export function useInvoicesQuery() {
  return useQuery({
    queryKey: queryKeys.invoices,
    queryFn: () => http.get<PaginatedPayload<unknown>>("/api/v1/finance/invoices"),
  });
}

export function useVerifyInvoiceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      invoiceId,
      payload,
    }: {
      invoiceId: number;
      payload: FormData | Record<string, unknown>;
    }) => http.post<unknown>(`/api/v1/finance/invoices/${invoiceId}/verify`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.invoices });
      qc.invalidateQueries({ queryKey: queryKeys.orders });
      qc.invalidateQueries({ queryKey: queryKeys.cashflow });
    },
  });
}

export function useCashflowQuery() {
  return useQuery({
    queryKey: queryKeys.cashflow,
    queryFn: () => http.get<unknown>("/api/v1/finance/cashflow"),
  });
}

export function useMonthlyReportQuery(month: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.financialReport(month),
    queryFn: () =>
      http.get<unknown>(`/api/v1/reports/financial?month=${encodeURIComponent(month)}&format=json`),
    enabled,
  });
}

