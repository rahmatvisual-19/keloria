"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import { CustomerType, OrderStatus, PoStatus } from "@/lib/types/domain";
import { queryKeys } from "./queryKeys";

// ============================================================================
// TIPE RESPONS API SCM
// ============================================================================

export interface ScmMaterial {
  material_id: number;
  material_name: string;
  unit: string;
  default_cost: string;
  is_active: boolean;
}

export interface ScmSupplier {
  supplier_id: number;
  supplier_name: string;
  contact_person: string | null;
  phone: string | null;
  address: string | null;
  is_active: boolean;
}

export interface ScmOrderItem {
  order_item_id: number;
  product_id: number;
  qty: number;
  sku_code: string;
  product_name: string;
}

export interface ScmOrder {
  order_id: number;
  order_number: string;
  order_date: string;
  order_channel: "Online" | "PO_Besar";
  order_status: OrderStatus;
  shipping_cost: string;
  total_amount: string;
  quarantine_doc_number: string | null;
  tracking_number: string | null;
  shipped_at: string | null;
  settlement_paid: boolean;
  has_zero_stock: boolean;
  has_po: boolean;
  has_received_po: boolean;
  requires_supplier_po: boolean;
  last_shipped_wa: {
    wa_log_id: number;
    send_mode: "MANUAL_LINK" | "GATEWAY_API";
    delivery_status: "PENDING_CLICK" | "SENT" | "FAILED";
    created_at: string;
  } | null;
  customer: {
    customer_id: number;
    customer_name: string;
    customer_type: CustomerType;
  };
  items: ScmOrderItem[];
}

export interface ScmOrderBomRequirement {
  material_id: number;
  material_name: string;
  unit: string;
  total_qty: number;
  default_cost: string;
  estimated_subtotal: string;
}

export interface ScmOrderBomResult {
  order_id: number;
  order_number: string;
  customer_name: string;
  order_status: OrderStatus;
  requirements: ScmOrderBomRequirement[];
  estimated_total_cost: string;
}

export interface ScmPurchaseOrder {
  po_id: number;
  po_number: string;
  order_id: number;
  supplier_id: number;
  po_date: string;
  total_cost: string;
  po_status: PoStatus;
  is_paid: boolean;
  paid_at: string | null;
  paid_by_name: string | null;
  order: {
    order_id: number;
    order_number: string;
  };
  supplier: {
    supplier_id: number;
    supplier_name: string;
  };
  items: {
    po_item_id: number;
    material_id: number;
    qty_ordered: number;
    unit: string;
    package_cost: string;
    subtotal_cost: string;
    material: {
      material_name: string;
    };
  }[];
}

export interface ScmStockAlertItem {
  product_id: number;
  sku_code: string;
  product_name: string;
  variant_size: string | null;
  unit: string;
  stock_online: number;
  min_stock_threshold: number;
  deficit: number;
}

export interface ScmStockAlertsResponse {
  count: number;
  items: ScmStockAlertItem[];
}

export interface AdvanceOrderStatusResult {
  order_id: number;
  order_number: string;
  order_status: OrderStatus;
  shipping_cost: string;
  quarantine_doc_number: string | null;
  tracking_number: string | null;
  shipped_at: string | null;
  settlement_invoice: {
    invoice_id: number;
    invoice_number: string;
    total_billed: string;
  } | null;
  wa_notification?: {
    wa_log_id: number;
    send_mode: "MANUAL_LINK" | "GATEWAY_API";
    delivery_status: "PENDING_CLICK" | "SENT" | "FAILED";
  } | null;
}

// ============================================================================
// ORDERS & PRODUKSI (KANBAN + BOM)
// ============================================================================

export function useScmOrdersQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.scmOrders,
    queryFn: () => http.get<ScmOrder[]>("/api/v1/scm/orders"),
    enabled,
  });
}

export function useUpdateOrderStatusMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      payload,
    }: {
      orderId: number;
      payload: {
        to_status: "Produksi" | "Packing" | "Karantina" | "Siap_Kirim" | "Dikirim" | "Selesai";
        quarantine_doc_number?: string | null;
        shipping_cost?: string | number;
        tracking_number?: string | null;
        note?: string;
      };
    }) => http.patch<AdvanceOrderStatusResult>(`/api/v1/scm/orders/${orderId}/status`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.scmOrders });
      qc.invalidateQueries({ queryKey: queryKeys.orders });
      qc.invalidateQueries({ queryKey: queryKeys.invoices });
      qc.invalidateQueries({ queryKey: queryKeys.cashflow });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useOrderBomQuery(orderId: number | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.orderBom(orderId ?? 0),
    queryFn: () => http.get<ScmOrderBomResult>(`/api/v1/scm/orders/${orderId}/bom`),
    enabled: enabled && orderId !== null && orderId > 0,
  });
}

// ============================================================================
// PURCHASE ORDERS (SUPPLIER)
// ============================================================================

export function usePurchaseOrdersQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.purchaseOrders,
    queryFn: () => http.get<PaginatedPayload<ScmPurchaseOrder>>("/api/v1/scm/purchase-orders?limit=100"),
    enabled,
  });
}

export function useCreatePurchaseOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      order_id: number;
      supplier_id: number;
      items: {
        material_id: number;
        qty_ordered: number;
        unit: string;
        package_cost: string | number;
      }[];
    }) => http.post<ScmPurchaseOrder>("/api/v1/scm/purchase-orders", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.purchaseOrders });
      qc.invalidateQueries({ queryKey: queryKeys.orders });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useUpdatePoStatusMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ poId, po_status }: { poId: number; po_status: "Diterima" | "Selesai" }) =>
      http.patch<{
        po_id: number;
        po_number: string;
        po_status: PoStatus;
        expense_auto_created: boolean;
      }>(`/api/v1/scm/purchase-orders/${poId}/status`, { po_status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.purchaseOrders });
      qc.invalidateQueries({ queryKey: queryKeys.expenses });
      qc.invalidateQueries({ queryKey: queryKeys.cashflow });
      qc.invalidateQueries({ queryKey: ["reports", "financial"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

// ============================================================================
// STOK ONLINE & ALERT STOCK
// ============================================================================

export function useStockAlertsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.stockAlerts,
    queryFn: () => http.get<ScmStockAlertsResponse>("/api/v1/scm/stock-alerts"),
    enabled,
  });
}

export function useStockPreparationMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      product_id: number;
      qty_added: number;
      production_date?: string;
      note?: string;
    }) =>
      http.post<{
        product_id: number;
        sku_code: string;
        product_name: string;
        previous_stock: number;
        qty_added: number;
        current_stock: number;
        production_date: string;
        note: string | null;
      }>("/api/v1/scm/stock-preparation", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.products });
      qc.invalidateQueries({ queryKey: queryKeys.stockAlerts });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

// ============================================================================
// MASTER BAHAN BAKU (MATERIALS) & SUPPLIER
// ============================================================================

export function useMaterialsQuery(enabled = true, includeInactive = false) {
  return useQuery({
    queryKey: [...queryKeys.materials, includeInactive ? "all" : "active"],
    queryFn: () =>
      http.get<ScmMaterial[]>(
        includeInactive ? "/api/v1/scm/materials?include_inactive=true" : "/api/v1/scm/materials",
      ),
    enabled,
  });
}

export function useCreateMaterialMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { material_name: string; unit: string; default_cost: string | number }) =>
      http.post<ScmMaterial>("/api/v1/scm/materials", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.materials });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useUpdateMaterialMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      materialId,
      payload,
    }: {
      materialId: number;
      payload: {
        material_name?: string;
        unit?: string;
        default_cost?: string | number;
        is_active?: boolean;
      };
    }) => http.patch<ScmMaterial>(`/api/v1/scm/materials/${materialId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.materials });
      qc.invalidateQueries({ queryKey: ["scm", "bom"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useDeleteMaterialMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (materialId: number) =>
      http.delete<{ material_id: number; is_active: boolean }>(
        `/api/v1/scm/materials/${materialId}`,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.materials });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useSuppliersQuery(enabled = true, includeInactive = false) {
  return useQuery({
    queryKey: [...queryKeys.suppliers, includeInactive ? "all" : "active"],
    queryFn: () =>
      http.get<ScmSupplier[]>(
        includeInactive ? "/api/v1/scm/suppliers?include_inactive=true" : "/api/v1/scm/suppliers",
      ),
    enabled,
  });
}

export function useCreateSupplierMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      supplier_name: string;
      contact_person?: string | null;
      phone?: string | null;
      address?: string | null;
    }) => http.post<ScmSupplier>("/api/v1/scm/suppliers", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.suppliers });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useUpdateSupplierMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      supplierId,
      payload,
    }: {
      supplierId: number;
      payload: {
        supplier_name?: string;
        contact_person?: string | null;
        phone?: string | null;
        address?: string | null;
        is_active?: boolean;
      };
    }) => http.patch<ScmSupplier>(`/api/v1/scm/suppliers/${supplierId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.suppliers });
      qc.invalidateQueries({ queryKey: queryKeys.purchaseOrders });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useDeleteSupplierMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (supplierId: number) =>
      http.delete<{ supplier_id: number; is_active: boolean }>(
        `/api/v1/scm/suppliers/${supplierId}`,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.suppliers });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}
