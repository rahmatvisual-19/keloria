import { Prisma } from "@prisma/client";
import { recordActivityLog } from "@/lib/activity-log";
import { BadRequestError, NotFoundError } from "@/lib/errors";
import { toDecimalString } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { ListWhatsAppLogsQuery, PrepareWhatsAppInput, WhatsAppEventType } from "./schema";
import {
  buildManualFollowupMessage,
  buildOrderCreatedMessage,
  buildOrderShippedMessage,
  buildPaymentVerifiedMessage,
  buildWhatsAppClickToSendUrl,
  normalizeIndonesianPhone,
} from "./templates";

export interface WhatsAppActor {
  user_id: number;
  full_name: string;
  role_name: string;
}

export interface WhatsAppGatewayConfig {
  provider: "fonnte" | "wablas";
  token: string;
}

export function getWhatsAppGatewayConfig(): WhatsAppGatewayConfig | null {
  const rawProvider = process.env.WA_GATEWAY_PROVIDER?.trim().toLowerCase();
  const token = process.env.WA_GATEWAY_TOKEN?.trim();
  if (!rawProvider || !token) return null;
  if (rawProvider === "fonnte" || rawProvider === "wablas") {
    return { provider: rawProvider, token };
  }
  return null;
}

async function sendViaWhatsAppGateway(
  config: WhatsAppGatewayConfig,
  normalizedPhone: string,
  messageText: string,
): Promise<{ sent: boolean; providerResponse: string }> {
  try {
    const endpoint =
      config.provider === "fonnte"
        ? "https://api.fonnte.com/send"
        : "https://console.wablas.com/api/send-message";

    const payload =
      config.provider === "fonnte"
        ? { target: normalizedPhone, message: messageText }
        : { phone: normalizedPhone, message: messageText };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: config.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });

    const bodyText = await res.text();
    const snippet = bodyText.slice(0, 480);

    if (!res.ok) {
      return {
        sent: false,
        providerResponse: `${config.provider} HTTP ${res.status}: ${snippet}`.slice(0, 500),
      };
    }

    return {
      sent: true,
      providerResponse: `${config.provider} OK: ${snippet}`.slice(0, 500),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown gateway error";
    return {
      sent: false,
      providerResponse: `${config.provider} ERROR: ${msg}`.slice(0, 500),
    };
  }
}

export interface PreparedWhatsAppResult {
  wa_log_id: number;
  order_id: number | null;
  invoice_id: number | null;
  recipient_name: string;
  recipient_phone: string;
  event_type: WhatsAppEventType;
  message_text: string;
  send_mode: "MANUAL_LINK" | "GATEWAY_API";
  delivery_status: "PENDING_CLICK" | "SENT" | "FAILED";
  provider_response: string | null;
  wa_url: string;
  created_at: string;
}

/**
 * Menyusun pesan template WA Bisnis Keloria untuk suatu event order/invoice,
 * mencatat log ke `whatsapp_logs`, dan:
 * - Mode Default Gratis (Rp 0): mengembalikan tautan `wa_url` (`https://wa.me/62...`) dengan status `PENDING_CLICK`.
 * - Mode Gateway API (bila `WA_GATEWAY_PROVIDER` & `WA_GATEWAY_TOKEN` diisi): mengirim otomatis dan menandai `SENT`/`FAILED`.
 */
export async function prepareOrSendWhatsAppService(
  input: PrepareWhatsAppInput,
  actorUserId?: number,
  actor?: WhatsAppActor,
): Promise<PreparedWhatsAppResult> {
  const order = await prisma.order.findUnique({
    where: { order_id: input.order_id },
    include: {
      customer: true,
      items: {
        include: {
          product: {
            select: { product_name: true, variant_size: true },
          },
        },
      },
      invoices: {
        include: {
          payments: {
            orderBy: { created_at: "desc" },
          },
        },
        orderBy: { issued_date: "desc" },
      },
    },
  });

  if (!order) {
    throw new NotFoundError("Pesanan tidak ditemukan.");
  }

  const recipientName = order.recipient_name?.trim() || order.customer.customer_name;
  const rawPhone = order.recipient_phone?.trim() || order.customer.default_phone;
  const normalizedPhone = normalizeIndonesianPhone(rawPhone);

  let resolvedInvoiceId: number | null = input.invoice_id ?? null;
  let messageText = input.custom_message ?? "";

  if (!messageText) {
    if (input.event_type === "ORDER_CREATED") {
      const targetInvoice =
        (input.invoice_id
          ? order.invoices.find((i) => i.invoice_id === input.invoice_id)
          : undefined) ??
        order.invoices.find((i) => i.invoice_type === "DP_50" || i.invoice_type === "FULL") ??
        order.invoices[0];

      resolvedInvoiceId = targetInvoice?.invoice_id ?? null;
      messageText = buildOrderCreatedMessage({
        recipientName,
        orderNumber: order.order_number,
        orderChannel: order.order_channel,
        items: order.items.map((it) => ({
          productName: it.product.product_name,
          variantSize: it.product.variant_size,
          qty: it.qty,
          subtotal: toDecimalString(it.subtotal.toString()),
        })),
        totalAmount: toDecimalString(order.total_amount.toString()),
        shippingCost: toDecimalString(order.shipping_cost.toString()),
        invoiceNumber: targetInvoice?.invoice_number ?? null,
        invoiceType: targetInvoice?.invoice_type ?? null,
        invoiceBilled: targetInvoice ? toDecimalString(targetInvoice.total_billed.toString()) : null,
      });
    } else if (input.event_type === "PAYMENT_VERIFIED") {
      const targetInvoice =
        (input.invoice_id
          ? order.invoices.find((i) => i.invoice_id === input.invoice_id)
          : undefined) ??
        order.invoices.find((i) => i.payments.length > 0) ??
        order.invoices[0];

      if (!targetInvoice) {
        throw new BadRequestError("Invoice untuk pesanan ini tidak ditemukan.");
      }

      resolvedInvoiceId = targetInvoice.invoice_id;
      const latestPayment = targetInvoice.payments[0];
      const amountPaid = latestPayment
        ? toDecimalString(latestPayment.amount_paid.toString())
        : toDecimalString(targetInvoice.total_billed.toString());

      messageText = buildPaymentVerifiedMessage({
        recipientName,
        orderNumber: order.order_number,
        invoiceNumber: targetInvoice.invoice_number,
        invoiceType: targetInvoice.invoice_type,
        amountPaid,
        paymentMethod: latestPayment?.payment_method ?? null,
        orderStatus: order.order_status,
      });
    } else if (input.event_type === "ORDER_SHIPPED") {
      if (!order.tracking_number?.trim()) {
        throw new BadRequestError(
          "Nomor resi pengiriman belum tercatat pada pesanan ini.",
        );
      }

      messageText = buildOrderShippedMessage({
        recipientName,
        orderNumber: order.order_number,
        trackingNumber: order.tracking_number.trim(),
        shippingAddress: order.shipping_address,
        items: order.items.map((it) => ({
          productName: it.product.product_name,
          qty: it.qty,
        })),
      });
    } else {
      messageText = buildManualFollowupMessage({
        recipientName,
        orderNumber: order.order_number,
        orderStatus: order.order_status,
        trackingNumber: order.tracking_number,
      });
    }
  }

  const waUrl = buildWhatsAppClickToSendUrl(normalizedPhone, messageText);
  const gatewayConfig = getWhatsAppGatewayConfig();

  let sendMode: "MANUAL_LINK" | "GATEWAY_API" = "MANUAL_LINK";
  let deliveryStatus: "PENDING_CLICK" | "SENT" | "FAILED" = "PENDING_CLICK";
  let providerResponse: string | null = null;

  if (gatewayConfig) {
    sendMode = "GATEWAY_API";
    const gatewayResult = await sendViaWhatsAppGateway(gatewayConfig, normalizedPhone, messageText);
    deliveryStatus = gatewayResult.sent ? "SENT" : "FAILED";
    providerResponse = gatewayResult.providerResponse;
  }

  const saved = await prisma.whatsAppLog.create({
    data: {
      order_id: order.order_id,
      invoice_id: resolvedInvoiceId,
      recipient_name: recipientName,
      recipient_phone: normalizedPhone,
      event_type: input.event_type,
      message_text: messageText,
      send_mode: sendMode,
      delivery_status: deliveryStatus,
      provider_response: providerResponse,
      triggered_by: actorUserId ?? null,
    },
  });

  if (actor) {
    try {
      await recordActivityLog({
        userId: actor.user_id,
        actorName: actor.full_name,
        actorRole: actor.role_name,
        moduleCode:
          input.event_type === "ORDER_SHIPPED"
            ? "SCM"
            : input.event_type === "PAYMENT_VERIFIED"
              ? "FINANCE"
              : "SALES",
        action: "CREATE",
        entityRef: order.order_number,
        description:
          sendMode === "GATEWAY_API"
            ? `Notifikasi WA (${input.event_type}) ke ${normalizedPhone}: ${deliveryStatus}.`
            : `Menyiapkan pesan WA Bisnis (${input.event_type}) untuk ${recipientName} (${normalizedPhone}).`,
      });
    } catch {
      // Jangan gagalkan respons WA bila audit log terkendala
    }
  }

  return {
    wa_log_id: saved.wa_log_id,
    order_id: saved.order_id,
    invoice_id: saved.invoice_id,
    recipient_name: saved.recipient_name,
    recipient_phone: saved.recipient_phone,
    event_type: saved.event_type as WhatsAppEventType,
    message_text: saved.message_text,
    send_mode: sendMode,
    delivery_status: deliveryStatus,
    provider_response: saved.provider_response,
    wa_url: waUrl,
    created_at: saved.created_at.toISOString(),
  };
}

/**
 * Helper aman untuk kirim otomatis khusus mode Gateway API (tidak berjalan saat mode gratis).
 * Dipanggil setelah transisi `Dikirim` (SCM) atau verifikasi bayar (Finance).
 */
export async function tryAutoSendGatewayWhatsApp(
  input: PrepareWhatsAppInput,
  actorUserId?: number,
  actor?: WhatsAppActor,
): Promise<PreparedWhatsAppResult | null> {
  if (!getWhatsAppGatewayConfig()) {
    return null;
  }
  try {
    return await prepareOrSendWhatsAppService(input, actorUserId, actor);
  } catch {
    return null;
  }
}

export async function listWhatsAppLogsService(query: ListWhatsAppLogsQuery) {
  const where: Prisma.WhatsAppLogWhereInput = {
    ...(query.order_id ? { order_id: query.order_id } : {}),
    ...(query.invoice_id ? { invoice_id: query.invoice_id } : {}),
    ...(query.event_type ? { event_type: query.event_type } : {}),
  };

  const rows = await prisma.whatsAppLog.findMany({
    where,
    include: {
      actor: { select: { user_id: true, full_name: true } },
    },
    orderBy: { created_at: "desc" },
    take: query.limit,
  });

  return rows.map((row) => ({
    wa_log_id: row.wa_log_id,
    order_id: row.order_id,
    invoice_id: row.invoice_id,
    recipient_name: row.recipient_name,
    recipient_phone: row.recipient_phone,
    event_type: row.event_type as WhatsAppEventType,
    message_text: row.message_text,
    send_mode: row.send_mode as "MANUAL_LINK" | "GATEWAY_API",
    delivery_status: row.delivery_status as "PENDING_CLICK" | "SENT" | "FAILED",
    provider_response: row.provider_response,
    triggered_by_name: row.actor?.full_name ?? null,
    wa_url: buildWhatsAppClickToSendUrl(row.recipient_phone, row.message_text),
    created_at: row.created_at.toISOString(),
  }));
}
