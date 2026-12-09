"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import {
  EmploymentType,
  PayScheme,
  PayrollType,
  RoleName,
  UserStatus,
} from "@/lib/types/domain";
import { queryKeys } from "./queryKeys";

export interface ApiEmployeeRow {
  user_id: number;
  role_id: number;
  role_name: RoleName;
  full_name: string;
  phone: string | null;
  employment_type: EmploymentType;
  pay_scheme: PayScheme;
  base_salary?: string;
  start_date: string | null;
  end_date: string | null;
  username: string;
  status: UserStatus;
  last_login: string | null;
}

export interface ApiPayrollRow {
  payroll_id: number;
  user_id: number;
  recorded_by: number;
  payment_date: string;
  payment_type: "Gaji_Bulanan" | "Upah_Mingguan" | "Kasbon";
  gross_amount: string;
  kasbon_deduction: string;
  net_amount: string;
  period_label: string | null;
  notes: string | null;
  employee: {
    user_id: number;
    full_name: string;
    employment_type?: EmploymentType;
  };
  recorder?: {
    user_id: number;
    full_name: string;
  };
}

export interface ApiPayrollsResponse {
  items: ApiPayrollRow[];
  totals: {
    total_gross: string;
    total_kasbon: string;
    total_net: string;
  };
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface CreateEmployeePayload {
  role_name: RoleName;
  full_name: string;
  phone?: string | null;
  employment_type: EmploymentType;
  pay_scheme: PayScheme;
  start_date?: string | null;
  end_date?: string | null;
  username: string;
  password: string;
  base_salary?: string;
}

export interface UpdateEmployeePayload {
  full_name?: string;
  phone?: string | null;
  employment_type?: EmploymentType;
  pay_scheme?: PayScheme;
  start_date?: string | null;
  end_date?: string | null;
}

export interface CreatePayrollPayload {
  user_id: number;
  payment_date?: string;
  payment_type: PayrollType | "Gaji_Bulanan" | "Upah_Mingguan" | "Kasbon";
  gross_amount: string;
  kasbon_deduction: string;
  period_label?: string | null;
  notes?: string | null;
}

export function useEmployeesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.employees,
    queryFn: () => http.get<PaginatedPayload<ApiEmployeeRow>>("/api/v1/hr/employees?limit=100"),
    enabled,
  });
}

export function useCreateEmployeeMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateEmployeePayload) =>
      http.post<ApiEmployeeRow>("/api/v1/hr/employees", payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.employees });
      void qc.invalidateQueries({ queryKey: queryKeys.users });
      void qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
    },
  });
}

export function useUpdateEmployeeMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: number; payload: UpdateEmployeePayload }) =>
      http.patch<ApiEmployeeRow>(`/api/v1/hr/employees/${userId}`, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.employees });
      void qc.invalidateQueries({ queryKey: queryKeys.users });
      void qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
    },
  });
}

export function usePayrollsQuery(
  params?: { user_id?: number; period_label?: string; limit?: number },
  enabled = true,
) {
  const sp = new URLSearchParams();
  sp.set("limit", String(params?.limit ?? 100));
  if (params?.user_id) sp.set("user_id", String(params.user_id));
  if (params?.period_label) sp.set("period_label", params.period_label);

  const qs = sp.toString();
  return useQuery({
    queryKey: [...queryKeys.payrolls, qs],
    queryFn: () => http.get<ApiPayrollsResponse>(`/api/v1/hr/payrolls?${qs}`),
    enabled,
  });
}

export function useCreatePayrollMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreatePayrollPayload) =>
      http.post<ApiPayrollRow>("/api/v1/hr/payrolls", payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.payrolls });
      void qc.invalidateQueries({ queryKey: queryKeys.cashflow });
      void qc.invalidateQueries({ queryKey: ["reports", "financial"] });
    },
  });
}

export function useDeletePayrollMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payrollId: number) =>
      http.delete<{ payroll_id: number; deleted: boolean }>(`/api/v1/hr/payrolls/${payrollId}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.payrolls });
      void qc.invalidateQueries({ queryKey: queryKeys.cashflow });
      void qc.invalidateQueries({ queryKey: ["reports", "financial"] });
    },
  });
}
