import { z } from "zod";

export const WA_EVENT_TYPES = [
  "ORDER_CREATED",
  "PAYMENT_VERIFIED",
  "ORDER_SHIPPED",
  "ORDER_COMPLETED_AUTO",
  "MANUAL_FOLLOWUP",
] as const;

export const WA_PREPARE_EVENT_TYPES = [
  "ORDER_CREATED",
  "PAYMENT_VERIFIED",
  "ORDER_SHIPPED",
  "MANUAL_FOLLOWUP",
] as const;

export type WhatsAppEventType = (typeof WA_EVENT_TYPES)[number];
export type WhatsAppPrepareEventType = (typeof WA_PREPARE_EVENT_TYPES)[number];

export const prepareWhatsAppSchema = z.object({
  event_type: z.enum(WA_PREPARE_EVENT_TYPES),
  order_id: z.coerce.number().int().positive("Order ID tidak valid."),
  invoice_id: z.coerce.number().int().positive("Invoice ID tidak valid.").optional(),
  custom_message: z.string().trim().min(1).max(2000).optional(),
});

export const listWhatsAppLogsQuerySchema = z.object({
  order_id: z.coerce.number().int().positive().optional(),
  invoice_id: z.coerce.number().int().positive().optional(),
  event_type: z.enum(WA_EVENT_TYPES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PrepareWhatsAppInput = z.infer<typeof prepareWhatsAppSchema>;
export type ListWhatsAppLogsQuery = z.infer<typeof listWhatsAppLogsQuerySchema>;
