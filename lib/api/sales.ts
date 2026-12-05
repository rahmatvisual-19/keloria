"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import {
  CustomerType,
  InvoiceType,
  OrderStatus,
  PaymentScheme,
  PaymentStatus,
  PoStatus,
} from "@/lib/types/domain";
import { queryKeys } from "./queryKeys";

// ============================================================================
// TIPE RESPONS API SALES
// ============================================================================

export type ApiOrderChannel = "Online" | "PO_Besar";

export interface SalesBomItem {
  bom_id: number;
  material_id: number;
  material_name: string;
  unit: string;
  qty_per_unit: number;
}

export interface SalesProduct {
  product_id: number;
  sku_code: string;
  product_name: string;
  variant_size: string | null;
  category: string;
  unit: string;
  unit_price: string;
  stock_online: number;
  min_stock_threshold: number;
  is_active: boolean;
  is_low_stock: boolean;
  bom_items: SalesBomItem[];
}

export interface SalesCustomer {
  customer_id: number;
  customer_name: string;
  customer_type: CustomerType;
  default_phone: string | null;
  default_address: string | null;
  is_active: boolean;
  total_orders: number;
}

export interface SalesOrderInvoiceSummary {
  invoice_id: number;
  invoice_number: string;
  invoice_type: InvoiceType;
  total_billed: string;
  payment_status: PaymentStatus;
}

export interface SalesOrderListItem {
  order_id: number;
  order_number: string;
  customer_id: number;
  order_date: string;
  order_channel: ApiOrderChannel;
  payment_scheme: PaymentScheme;
  recipient_name: string;
  recipient_phone: string;
  shipping_address: string;
  shipping_cost: string;
  total_amount: string;
  tracking_number: string | null;
  quarantine_doc_number: string | null;
  order_status: OrderStatus;
  customer: {
    customer_id: number;
    customer_name: string;
    customer_type: CustomerType;
  };
  creator: {
    user_id: number;
    full_name: string;
  };
  invoices: SalesOrderInvoiceSummary[];
  _count: {
    items: number;
  };
}

export interface SalesOrderDetail {
  order_id: number;
  order_number: string;
  customer_id: number;
  order_date: string;
  order_channel: ApiOrderChannel;
  payment_scheme: PaymentScheme;
  recipient_name: string;
  recipient_phone: string;
  shipping_address: string;
  shipping_cost: string;
  total_amount: string;
  tracking_number: string | null;
  quarantine_doc_number: string | null;
  order_status: OrderStatus;
  customer: {
    customer_id: number;
    customer_name: string;
    customer_type: CustomerType;
    default_phone: string | null;
    default_address: string | null;
  };
  creator: {
    user_id: number;
    full_name: string;
    username: string;
  };
  items: {
    order_item_id: number;
    product_id: number;
    qty: number;
    unit_price_snapshot: string;
    subtotal: string;
    product: {
      product_id: number;
      sku_code: string;
      product_name: string;
      variant_size: string | null;
    };
  }[];
  status_logs: {
    log_id: number;
    from_status: OrderStatus | null;
    to_status: OrderStatus;
    changed_at: string;
    note: string | null;
    actor: {
      user_id: number;
      full_name: string;
    };
  }[];
  invoices: {
    invoice_id: number;
    invoice_number: string;
    invoice_type: InvoiceType;
    issued_date: string;
    total_billed: string;
    shipping_cost_billed: string;
    payment_status: PaymentStatus;
  }[];
  purchase_orders: {
    po_id: number;
    po_number: string;
    po_date: string;
    total_cost: string;
    po_status: PoStatus;
    supplier: {
      supplier_id: number;
      supplier_name: string;
    };
  }[];
}

export interface CreateOrderResult {
  order: {
    order_id: number;
    order_number: string;
    total_amount: string;
    shipping_cost: string;
    order_channel: ApiOrderChannel;
    payment_scheme: PaymentScheme;
    order_status: OrderStatus;
  };
  invoice: {
    invoice_id: number;
    invoice_number: string;
    invoice_type: InvoiceType;
    total_billed: string;
    shipping_cost_billed: string;
    payment_status: PaymentStatus;
  };
}

export interface CancelOrderResult {
  order_id: number;
  order_number: string;
  order_status: OrderStatus;
  stock_restored: boolean;
}

export interface SalesDashboardData {
  period_months: number;
  summary: {
    b2b_omzet: string;
    b2c_omzet: string;
    b2b_transactions: number;
    b2c_transactions: number;
    b2c_revenue_ratio_percent: number;
  };
  monthly_series: {
    month: string;
    b2b_omzet: string;
    b2c_omzet: string;
    b2b_trx: number;
    b2c_trx: number;
  }[];
}

export interface SalesMaterialOption {
  material_id: number;
  material_name: string;
  unit: string;
  default_cost: string;
  is_active: boolean;
}

// ============================================================================
// PAYLOAD MUTASI
// ============================================================================

export interface CreateProductPayload {
  sku_code: string;
  product_name: string;
  variant_size?: string | null;
  category: string;
  unit: string;
  unit_price: string | number;
  stock_online?: number;
  min_stock_threshold?: number;
  is_active?: boolean;
  bom_items?: { material_id: number; qty_per_unit: number }[];
}

export type UpdateProductPayload = Partial<CreateProductPayload>;

export interface CreateCustomerPayload {
  customer_name: string;
  customer_type: CustomerType;
  default_phone?: string | null;
  default_address?: string | null;
}

export interface UpdateCustomerPayload extends Partial<CreateCustomerPayload> {
  is_active?: boolean;
}

export interface CreateOrderPayload {
  customer_id: number;
  order_channel: "Online" | "PO_Besar" | "PO Besar";
  recipient_name: string;
  recipient_phone: string;
  shipping_address: string;
  shipping_cost?: string | number;
  items: { product_id: number; qty: number }[];
  note?: string;
}

// ============================================================================
// PRODUK & BOM HOOKS
// ============================================================================

export interface ListProductsParams {
  search?: string;
  category?: string;
  is_active?: boolean;
  low_stock_only?: boolean;
  page?: number;
  limit?: number;
}

export function useProductsQuery(params: string | ListProductsParams = {}, enabled = true) {
  const normalized: ListProductsParams = typeof params === "string" ? { search: params } : params;
  const sp = new URLSearchParams();
  if (normalized.search) sp.set("search", normalized.search);
  if (normalized.category) sp.set("category", normalized.category);
  if (normalized.is_active !== undefined) sp.set("is_active", String(normalized.is_active));
  if (normalized.low_stock_only !== undefined) {
    sp.set("low_stock_only", String(normalized.low_stock_only));
  }
  if (normalized.page) sp.set("page", String(normalized.page));
  if (normalized.limit) sp.set("limit", String(normalized.limit));
  const qs = sp.toString() ? `?${sp.toString()}` : "";

  return useQuery({
    queryKey: [...queryKeys.products, normalized],
    queryFn: () => http.get<PaginatedPayload<SalesProduct>>(`/api/v1/sales/products${qs}`),
    enabled,
  });
}

export function useCreateProductMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateProductPayload) =>
      http.post<SalesProduct>("/api/v1/sales/products", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.products });
      qc.invalidateQueries({ queryKey: queryKeys.stockAlerts });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useUpdateProductMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, payload }: { productId: number; payload: UpdateProductPayload }) =>
      http.patch<SalesProduct>(`/api/v1/sales/products/${productId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.products });
      qc.invalidateQueries({ queryKey: queryKeys.stockAlerts });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useDeleteProductMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (productId: number) =>
      http.delete<{ product_id: number; is_active: boolean }>(
        `/api/v1/sales/products/${productId}`,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.products });
      qc.invalidateQueries({ queryKey: queryKeys.stockAlerts });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

/**
 * Mengambil daftar bahan baku aktif dari SCM untuk editor BOM pada modal produk Sales.
 */
export function useSalesMaterialsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.materials,
    queryFn: () => http.get<SalesMaterialOption[]>("/api/v1/scm/materials"),
    enabled,
  });
}

// ============================================================================
// PELANGGAN HOOKS
// ============================================================================

export interface ListCustomersParams {
  search?: string;
  customer_type?: CustomerType;
  is_active?: boolean;
  page?: number;
  limit?: number;
}

export function useCustomersQuery(params: string | ListCustomersParams = {}, enabled = true) {
  const normalized: ListCustomersParams = typeof params === "string" ? { search: params } : params;
  const sp = new URLSearchParams();
  if (normalized.search) sp.set("search", normalized.search);
  if (normalized.customer_type) sp.set("customer_type", normalized.customer_type);
  if (normalized.is_active !== undefined) sp.set("is_active", String(normalized.is_active));
  if (normalized.page) sp.set("page", String(normalized.page));
  if (normalized.limit) sp.set("limit", String(normalized.limit));
  const qs = sp.toString() ? `?${sp.toString()}` : "";

  return useQuery({
    queryKey: [...queryKeys.customers, normalized],
    queryFn: () => http.get<PaginatedPayload<SalesCustomer>>(`/api/v1/sales/customers${qs}`),
    enabled,
  });
}

export function useCreateCustomerMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCustomerPayload) =>
      http.post<SalesCustomer>("/api/v1/sales/customers", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.customers });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useUpdateCustomerMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ customerId, payload }: { customerId: number; payload: UpdateCustomerPayload }) =>
      http.patch<SalesCustomer>(`/api/v1/sales/customers/${customerId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.customers });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useDeleteCustomerMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (customerId: number) =>
      http.delete<{ customer_id: number; is_active: boolean }>(
        `/api/v1/sales/customers/${customerId}`,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.customers });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

// ============================================================================
// PESANAN (ORDERS) & DASBOR PENJUALAN HOOKS
// ============================================================================

export interface ListOrdersParams {
  channel?: string;
  status?: string;
  customer_id?: number;
  date_from?: string;
  date_to?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export function useOrdersQuery(params?: ListOrdersParams, enabled = true) {
  const sp = new URLSearchParams();
  if (params?.channel && params.channel !== "ALL") sp.set("order_channel", params.channel);
  if (params?.status && params.status !== "ALL") sp.set("order_status", params.status);
  if (params?.customer_id) sp.set("customer_id", String(params.customer_id));
  if (params?.date_from) sp.set("date_from", params.date_from);
  if (params?.date_to) sp.set("date_to", params.date_to);
  if (params?.search) sp.set("search", params.search);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString() ? `?${sp.toString()}` : "";

  return useQuery({
    queryKey: [...queryKeys.orders, params],
    queryFn: () => http.get<PaginatedPayload<SalesOrderListItem>>(`/api/v1/sales/orders${qs}`),
    enabled,
  });
}

export function useOrderDetailQuery(orderId: number | null) {
  return useQuery({
    queryKey: [...queryKeys.orders, "detail", orderId],
    queryFn: () => http.get<SalesOrderDetail>(`/api/v1/sales/orders/${orderId}`),
    enabled: orderId !== null && orderId > 0,
  });
}

export function useCreateOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateOrderPayload) =>
      http.post<CreateOrderResult>("/api/v1/sales/orders", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.orders });
      qc.invalidateQueries({ queryKey: queryKeys.invoices });
      qc.invalidateQueries({ queryKey: queryKeys.products });
      qc.invalidateQueries({ queryKey: queryKeys.customers });
      qc.invalidateQueries({ queryKey: queryKeys.stockAlerts });
      qc.invalidateQueries({ queryKey: ["sales", "dashboard"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useCancelOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, reason }: { orderId: number; reason: string }) =>
      http.post<CancelOrderResult>(`/api/v1/sales/orders/${orderId}/cancel`, { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.orders });
      qc.invalidateQueries({ queryKey: queryKeys.invoices });
      qc.invalidateQueries({ queryKey: queryKeys.products });
      qc.invalidateQueries({ queryKey: queryKeys.stockAlerts });
      qc.invalidateQueries({ queryKey: ["sales", "dashboard"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useSalesDashboardQuery(months = 6, enabled = true) {
  return useQuery({
    queryKey: queryKeys.salesDashboard(months),
    queryFn: () => http.get<SalesDashboardData>(`/api/v1/sales/dashboard?months=${months}`),
    enabled,
  });
}
