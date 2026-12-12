"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import {
  CustomerType,
  InvoiceType,
  OrderStatus,
  PaymentStatus,
} from "@/lib/types/domain";
import { queryKeys } from "./queryKeys";

// ============================================================================
// TIPE RESPONS API FINANCE
// ============================================================================

export type ApiExpenseCategory =
  | "Pembelian_Supplier"
  | "Ongkir"
  | "Kemasan"
  | "Operasional"
  | "Lain";

export interface FinanceInvoicePayment {
  payment_id: number;
  payment_date: string;
  amount_paid: string;
  payment_method: string | null;
  proof_file_path: string | null;
  proof_note: string | null;
}

export interface FinanceInvoiceItem {
  invoice_id: number;
  invoice_number: string;
  order_id: number;
  invoice_type: InvoiceType;
  issued_date: string;
  total_billed: string;
  shipping_cost_billed: string;
  payment_status: PaymentStatus;
  amount_paid: string;
  remaining_amount: string;
  order: {
    order_id: number;
    order_number: string;
    order_status: OrderStatus;
    customer: {
      customer_id: number;
      customer_name: string;
      customer_type: CustomerType;
    };
  };
  payments: FinanceInvoicePayment[];
}

export interface VerifyPaymentResult {
  payment: {
    payment_id: number;
    invoice_id: number;
    amount_paid: string;
    payment_method: string | null;
    proof_file_path: string | null;
    proof_note: string | null;
  };
  invoice_status: PaymentStatus;
  order_status: OrderStatus;
  remaining_after: string;
  wa_notification?: {
    wa_log_id: number;
    send_mode: "MANUAL_LINK" | "GATEWAY_API";
    delivery_status: "PENDING_CLICK" | "SENT" | "FAILED";
  } | null;
}

export interface FinanceExpenseItem {
  expense_id: number;
  po_id: number | null;
  recorded_by: number;
  expense_date: string;
  category: ApiExpenseCategory;
  description: string;
  amount: string;
  recorder: {
    user_id: number;
    full_name: string;
  };
  purchase_order: {
    po_id: number;
    po_number: string;
    supplier: {
      supplier_name: string;
    };
    order: {
      order_id: number;
      order_number: string;
      customer: {
        customer_name: string;
      };
    };
  } | null;
}

export interface FinanceFinancialSummary {
  kas_masuk: string;
  total_expenses: string;
  total_payrolls: string;
  kas_keluar: string;
  piutang: string;
  laba_rugi_bersih: string;
}

export interface FinanceReceivableItem {
  invoice_id: number;
  invoice_number: string;
  order_number: string;
  customer_name: string;
  invoice_type: InvoiceType;
  issued_date: string;
  total_billed: string;
  amount_paid: string;
  remaining_amount: string;
  aging_days: number;
  payment_status: PaymentStatus;
}

export interface FinanceCashflowData {
  summary: FinanceFinancialSummary;
  receivables: FinanceReceivableItem[];
}

export interface FinanceMonthlyReportData {
  period: string;
  summary: FinanceFinancialSummary;
  payments: {
    date: string;
    created_at?: string;
    invoice_number: string;
    term_type: string;
    amount_paid: string;
  }[];
  expenses: {
    date: string;
    created_at?: string;
    category: string;
    description: string;
    amount: string;
  }[];
  payrolls: {
    date: string;
    created_at?: string;
    employee_name: string;
    payment_type: string;
    net_amount: string;
  }[];
}

// ============================================================================
// PAYLOAD MUTASI
// ============================================================================

export interface CreateExpensePayload {
  expense_date?: string;
  category: string;
  description: string;
  amount: string | number;
}

export type UpdateExpensePayload = Partial<CreateExpensePayload>;

// ============================================================================
// INVOICES & VERIFIKASI PEMBAYARAN
// ============================================================================

export interface ListInvoicesParams {
  payment_status?: string;
  invoice_type?: string;
  order_id?: number;
  search?: string;
  page?: number;
  limit?: number;
}

export function useInvoicesQuery(params?: ListInvoicesParams, enabled = true) {
  const sp = new URLSearchParams();
  if (params?.payment_status && params.payment_status !== "ALL") {
    sp.set("payment_status", params.payment_status);
  }
  if (params?.invoice_type && params.invoice_type !== "ALL") {
    sp.set("invoice_type", params.invoice_type);
  }
  if (params?.order_id) sp.set("order_id", String(params.order_id));
  if (params?.search) sp.set("search", params.search);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString() ? `?${sp.toString()}` : "";

  return useQuery({
    queryKey: [...queryKeys.invoices, params],
    queryFn: () => http.get<PaginatedPayload<FinanceInvoiceItem>>(`/api/v1/finance/invoices${qs}`),
    enabled,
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
    }) => http.post<VerifyPaymentResult>(`/api/v1/finance/invoices/${invoiceId}/verify`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.invoices });
      qc.invalidateQueries({ queryKey: queryKeys.orders });
      qc.invalidateQueries({ queryKey: queryKeys.cashflow });
      qc.invalidateQueries({ queryKey: ["reports", "financial"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

// ============================================================================
// BIAYA (EXPENSES)
// ============================================================================

export interface ListExpensesParams {
  category?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export function useExpensesQuery(params?: ListExpensesParams, enabled = true) {
  const sp = new URLSearchParams();
  if (params?.category && params.category !== "ALL") sp.set("category", params.category);
  if (params?.date_from) sp.set("date_from", params.date_from);
  if (params?.date_to) sp.set("date_to", params.date_to);
  if (params?.search) sp.set("search", params.search);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString() ? `?${sp.toString()}` : "";

  return useQuery({
    queryKey: [...queryKeys.expenses, params],
    queryFn: () => http.get<PaginatedPayload<FinanceExpenseItem>>(`/api/v1/finance/expenses${qs}`),
    enabled,
  });
}

export function useCreateExpenseMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateExpensePayload) =>
      http.post<FinanceExpenseItem>("/api/v1/finance/expenses", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.expenses });
      qc.invalidateQueries({ queryKey: queryKeys.cashflow });
      qc.invalidateQueries({ queryKey: ["reports", "financial"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useUpdateExpenseMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ expenseId, payload }: { expenseId: number; payload: UpdateExpensePayload }) =>
      http.patch<FinanceExpenseItem>(`/api/v1/finance/expenses/${expenseId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.expenses });
      qc.invalidateQueries({ queryKey: queryKeys.cashflow });
      qc.invalidateQueries({ queryKey: ["reports", "financial"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useDeleteExpenseMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (expenseId: number) =>
      http.delete<{ expense_id: number; deleted: boolean }>(`/api/v1/finance/expenses/${expenseId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.expenses });
      qc.invalidateQueries({ queryKey: queryKeys.cashflow });
      qc.invalidateQueries({ queryKey: ["reports", "financial"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

// ============================================================================
// ARUS KAS & LAPORAN BULANAN
// ============================================================================

export function useCashflowQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.cashflow,
    queryFn: () => http.get<FinanceCashflowData>("/api/v1/finance/cashflow"),
    enabled,
  });
}

export function useMonthlyReportQuery(month: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.financialReport(month),
    queryFn: () =>
      http.get<FinanceMonthlyReportData>(
        `/api/v1/reports/financial?month=${encodeURIComponent(month)}&format=json`,
      ),
    enabled,
  });
}

// ============================================================================
// VERIFIKASI PEMBAYARAN PO SUPPLIER (DARI SCM)
// ============================================================================

export interface FinancePendingPo {
  po_id: number;
  po_number: string;
  po_date: string;
  total_cost: string;
  po_status: string;
  supplier: {
    supplier_id: number;
    supplier_name: string;
  };
  order: {
    order_id: number;
    order_number: string;
    customer: {
      customer_name: string;
    };
  };
  items: {
    po_item_id: number;
    material_name: string;
    qty_ordered: number;
    unit: string;
    subtotal_cost: string;
  }[];
}

export function usePendingPoQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.pendingPos,
    queryFn: () => http.get<{ items: FinancePendingPo[] }>("/api/v1/finance/purchase-orders/pending"),
    enabled,
  });
}

export function useVerifyPoPaymentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ poId, formData }: { poId: number; formData: FormData }) =>
      http.post<{
        expense_id: number;
        po_id: number;
        po_number: string;
        amount: string;
        proof_file_path: string;
      }>(`/api/v1/finance/purchase-orders/${poId}/verify`, formData),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.pendingPos });
      qc.invalidateQueries({ queryKey: queryKeys.expenses });
      qc.invalidateQueries({ queryKey: queryKeys.purchaseOrders });
      qc.invalidateQueries({ queryKey: queryKeys.cashflow });
      qc.invalidateQueries({ queryKey: ["reports", "financial"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}
