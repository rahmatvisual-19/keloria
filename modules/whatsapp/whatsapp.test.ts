import { describe, expect, it } from "vitest";
import { BadRequestError } from "@/lib/errors";
import { listWhatsAppLogsQuerySchema, prepareWhatsAppSchema } from "./schema";
import {
  buildManualFollowupMessage,
  buildOrderCreatedMessage,
  buildOrderShippedMessage,
  buildPaymentVerifiedMessage,
  buildWhatsAppClickToSendUrl,
  normalizeIndonesianPhone,
} from "./templates";

describe("Modul WhatsApp Bisnis Keloria (modules/whatsapp)", () => {
  it("menormalisasi nomor HP Indonesia ke format 628xxx dan menolak nomor tidak valid", () => {
    expect(normalizeIndonesianPhone("081234567890")).toBe("6281234567890");
    expect(normalizeIndonesianPhone("+62 812-3456-7890")).toBe("6281234567890");
    expect(normalizeIndonesianPhone("6281234567890")).toBe("6281234567890");
    expect(normalizeIndonesianPhone("62081234567890")).toBe("6281234567890");
    expect(normalizeIndonesianPhone("81234567890")).toBe("6281234567890");

    expect(() => normalizeIndonesianPhone("")).toThrow(BadRequestError);
    expect(() => normalizeIndonesianPhone("08123")).toThrow(BadRequestError);
    expect(() => normalizeIndonesianPhone(null)).toThrow(BadRequestError);
    expect(() => normalizeIndonesianPhone("081234567890123456")).toThrow(BadRequestError);
  });

  it("menyusun URL Click-to-Send wa.me dengan teks ter-encode", () => {
    const url = buildWhatsAppClickToSendUrl("6281234567890", "Halo Kak!\nPesanan #ORD-001");
    expect(url).toBe("https://wa.me/6281234567890?text=Halo%20Kak!%0APesanan%20%23ORD-001");
  });

  it("menyusun template ORDER_CREATED untuk B2B (DP 50%) dan B2C (Bayar Penuh)", () => {
    const b2bMsg = buildOrderCreatedMessage({
      recipientName: "PT Mitra Sehat",
      orderNumber: "ORD-2026-0001",
      orderChannel: "PO_Besar",
      items: [
        {
          productName: "MoriFlour",
          variantSize: "500g",
          qty: 10,
          subtotal: "1000000.00",
        },
      ],
      totalAmount: "1000000.00",
      shippingCost: "0.00",
      invoiceNumber: "INV-2026-0001",
      invoiceType: "DP_50",
      invoiceBilled: "500000.00",
    });

    expect(b2bMsg).toContain("PT Mitra Sehat");
    expect(b2bMsg).toContain("ORD-2026-0001");
    expect(b2bMsg).toContain("10x MoriFlour (500g)");
    expect(b2bMsg).toContain("Tagihan DP 50% (INV-2026-0001)");

    const b2cMsg = buildOrderCreatedMessage({
      recipientName: "Siti Aminah",
      orderNumber: "ORD-2026-0002",
      orderChannel: "Online",
      items: [{ productName: "Teh Kelor", qty: 2, subtotal: "96000.00" }],
      totalAmount: "96000.00",
      shippingCost: "15000.00",
      invoiceNumber: "INV-2026-0002",
      invoiceType: "FULL",
      invoiceBilled: "111000.00",
    });

    expect(b2cMsg).toContain("Ongkos Kirim");
    expect(b2cMsg).toContain("Tagihan Bayar Penuh (INV-2026-0002)");
  });

  it("menyusun template PAYMENT_VERIFIED sesuai status pesanan terbaru", () => {
    const dpMsg = buildPaymentVerifiedMessage({
      recipientName: "Toko Sehat",
      orderNumber: "ORD-2026-0001",
      invoiceNumber: "INV-2026-0001",
      invoiceType: "DP_50",
      amountPaid: "500000.00",
      paymentMethod: "Transfer Bank",
      orderStatus: "DP_Lunas",
    });
    expect(dpMsg).toContain("INV-2026-0001 (DP 50%)");
    expect(dpMsg).toContain("Transfer Bank");
    expect(dpMsg).toContain("DP Lunas");

    const packingMsg = buildPaymentVerifiedMessage({
      recipientName: "Siti Aminah",
      orderNumber: "ORD-2026-0002",
      invoiceNumber: "INV-2026-0002",
      invoiceType: "FULL",
      amountPaid: "111000.00",
      paymentMethod: "QRIS",
      orderStatus: "Packing",
    });
    expect(packingMsg).toContain("Lunas & Packing");
  });

  it("menyusun template ORDER_SHIPPED dengan nomor resi dan SOP konfirmasi 14 hari", () => {
    const shippedMsg = buildOrderShippedMessage({
      recipientName: "Rina Wijaya",
      orderNumber: "ORD-2026-0003",
      trackingNumber: "JNE-CARGO-991022",
      shippingAddress: "Jl. Asia Afrika No. 12, Bandung",
      items: [{ productName: "MoriFlour", qty: 5 }],
    });

    expect(shippedMsg).toContain("ORD-2026-0003");
    expect(shippedMsg).toContain("JNE-CARGO-991022");
    expect(shippedMsg).toContain("membalas chat WhatsApp ini");
    expect(shippedMsg).toContain("14 hari");

    const followup = buildManualFollowupMessage({
      recipientName: "Rina Wijaya",
      orderNumber: "ORD-2026-0003",
      orderStatus: "Dikirim",
      trackingNumber: "JNE-CARGO-991022",
    });
    expect(followup).toContain("ORD-2026-0003");
    expect(followup).toContain("JNE-CARGO-991022");
  });

  it("memvalidasi skema request prepare dan query logs WhatsApp", () => {
    expect(
      prepareWhatsAppSchema.safeParse({
        event_type: "ORDER_SHIPPED",
        order_id: 12,
      }).success,
    ).toBe(true);

    expect(
      prepareWhatsAppSchema.safeParse({
        event_type: "UNKNOWN_EVENT",
        order_id: 12,
      }).success,
    ).toBe(false);

    const parsedQuery = listWhatsAppLogsQuerySchema.parse({ order_id: "15" });
    expect(parsedQuery).toEqual({ order_id: 15, limit: 20 });
  });
});
