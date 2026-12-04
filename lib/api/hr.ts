"use client";

import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import { queryKeys } from "./queryKeys";

export function useEmployeesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.employees,
    queryFn: () => http.get<PaginatedPayload<unknown>>("/api/v1/hr/employees"),
    enabled,
  });
}

export function usePayrollsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.payrolls,
    queryFn: () => http.get<unknown>("/api/v1/hr/payrolls"),
    enabled,
  });
}

