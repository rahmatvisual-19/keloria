"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { queryKeys } from "./queryKeys";

export type ApiWhatsAppEventType =
  | "ORDER_CREATED"
  | "PAYMENT_VERIFIED"
  | "ORDER_SHIPPED"
  | "ORDER_COMPLETED_AUTO"
  | "MANUAL_FOLLOWUP";

export type ApiWhatsAppPrepareEventType =
  | "ORDER_CREATED"
  | "PAYMENT_VERIFIED"
  | "ORDER_SHIPPED"
  | "MANUAL_FOLLOWUP";

export interface WhatsAppPreparedResult {
  wa_log_id: number;
  order_id: number | null;
  invoice_id: number | null;
  recipient_name: string;
  recipient_phone: string;
  event_type: ApiWhatsAppEventType;
  message_text: string;
  send_mode: "MANUAL_LINK" | "GATEWAY_API";
  delivery_status: "PENDING_CLICK" | "SENT" | "FAILED";
  provider_response: string | null;
  wa_url: string;
  created_at: string;
}

export interface WhatsAppLogItem extends WhatsAppPreparedResult {
  triggered_by_name: string | null;
}

export interface PrepareWhatsAppPayload {
  event_type: ApiWhatsAppPrepareEventType;
  order_id: number;
  invoice_id?: number;
  custom_message?: string;
}

export interface ListWhatsAppLogsParams {
  order_id?: number;
  invoice_id?: number;
  event_type?: ApiWhatsAppEventType;
  limit?: number;
}

export function useWhatsAppLogsQuery(params?: ListWhatsAppLogsParams, enabled = true) {
  const sp = new URLSearchParams();
  if (params?.order_id) sp.set("order_id", String(params.order_id));
  if (params?.invoice_id) sp.set("invoice_id", String(params.invoice_id));
  if (params?.event_type) sp.set("event_type", params.event_type);
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString() ? `?${sp.toString()}` : "";

  return useQuery({
    queryKey: [...queryKeys.whatsappLogs, params],
    queryFn: () => http.get<WhatsAppLogItem[]>(`/api/v1/whatsapp/logs${qs}`),
    enabled,
  });
}

export function usePrepareWhatsAppMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: PrepareWhatsAppPayload) =>
      http.post<WhatsAppPreparedResult>("/api/v1/whatsapp/prepare", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.whatsappLogs });
      qc.invalidateQueries({ queryKey: queryKeys.scmOrders });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}
