import { describe, expect, it } from "vitest";
import { BadRequestError } from "@/lib/errors";
import {
  assertOrderCancellable,
  computeOrderTotals,
  normalizeOrderChannel,
  resolvePaymentScheme,
  shouldRestoreOnlineStockOnCancel,
} from "./rules";
import { createCustomerSchema, createOrderSchema, updateCustomerSchema } from "./schema";

describe("Aturan Bisnis Modul Sales (modules/sales/rules.ts)", () => {
  it("menghitung subtotal snapshot, total order, dan Invoice DP 50% otomatis untuk PO Besar (B2B)", () => {
    const result = computeOrderTotals(
      [
        { product_id: 1, qty: 10, unit_price: "165000.00" },
        { product_id: 2, qty: 5, unit_price: "48000.00" },
      ],
      "0.00",
      "PO_Besar",
    );

    expect(result.total_amount).toBe("1890000.00");
    expect(result.initial_invoice_type).toBe("DP_50");
    expect(result.initial_invoice_billed).toBe("945000.00");
    expect(result.items[0]?.unit_price_snapshot).toBe("165000.00");
    expect(result.items[0]?.subtotal).toBe("1650000.00");
  });

  it("menghitung Invoice FULL (total + ongkir) untuk pesanan Online (B2C)", () => {
    const result = computeOrderTotals(
      [{ product_id: 1, qty: 2, unit_price: "48000.00" }],
      "24000.00",
      "Online",
    );

    expect(result.total_amount).toBe("96000.00");
    expect(result.initial_invoice_type).toBe("FULL");
    expect(result.initial_invoice_billed).toBe("120000.00");
  });

  it("menormalkan kanal dan menentukan skema pembayaran dengan benar", () => {
    expect(normalizeOrderChannel("PO Besar")).toBe("PO_Besar");
    expect(normalizeOrderChannel("Online")).toBe("Online");
    expect(resolvePaymentScheme("PO_Besar")).toBe("DP_50");
    expect(resolvePaymentScheme("Online")).toBe("FULL");
  });

  it("mengizinkan pembatalan hanya sebelum status Dikirim dan mengembalikan stok khusus B2C", () => {
    expect(() => assertOrderCancellable("Menunggu_Pembayaran")).not.toThrow();
    expect(() => assertOrderCancellable("Siap_Kirim")).not.toThrow();
    expect(() => assertOrderCancellable("Dikirim")).toThrow(BadRequestError);
    expect(() => assertOrderCancellable("Selesai")).toThrow(BadRequestError);
    expect(() => assertOrderCancellable("Dibatalkan")).toThrow(BadRequestError);

    expect(shouldRestoreOnlineStockOnCancel("Online", "Packing")).toBe(true);
    expect(shouldRestoreOnlineStockOnCancel("PO_Besar", "Produksi")).toBe(false);
    expect(shouldRestoreOnlineStockOnCancel("Online", "Dikirim")).toBe(false);
  });
});

describe("Validasi Skema Modul Sales (modules/sales/schema.ts)", () => {
  it("menerima nomor telepon pelanggan hanya angka, kosong/null, atau tidak diisi saat update parsial", () => {
    const validDigits = createCustomerSchema.parse({
      customer_name: "Toko Sehat Makmur",
      customer_type: "B2B",
      default_phone: "081234567890",
      default_address: "Jl. Merdeka No. 10",
    });
    expect(validDigits.default_phone).toBe("081234567890");

    const emptyPhone = createCustomerSchema.parse({
      customer_name: "Budi Santoso",
      customer_type: "B2C",
      default_phone: "   ",
    });
    expect(emptyPhone.default_phone).toBeNull();

    const nullPhone = createCustomerSchema.parse({
      customer_name: "Siti Aminah",
      default_phone: null,
    });
    expect(nullPhone.default_phone).toBeNull();

    const partialUpdate = updateCustomerSchema.parse({ is_active: true });
    expect(partialUpdate.default_phone).toBeUndefined();
  });

  it("menolak nomor telepon pelanggan yang mengandung huruf, spasi, tanda hubung, atau simbol", () => {
    for (const invalidPhone of ["0812abc", "0812-3456-7890", "+628123456789", "0812 3456 7890"]) {
      const result = createCustomerSchema.safeParse({
        customer_name: "Toko Sehat",
        customer_type: "B2B",
        default_phone: invalidPhone,
      });
      expect(result.success).toBe(false);
    }
  });

  it("memvalidasi recipient_phone pada pesanan hanya angka dan minimal 6 digit", () => {
    const baseOrder = {
      customer_id: 1,
      order_channel: "Online" as const,
      recipient_name: "Rina Wijaya",
      shipping_address: "Jl. Sudirman No. 45, Bandung",
      items: [{ product_id: 1, qty: 2 }],
    };

    expect(
      createOrderSchema.safeParse({ ...baseOrder, recipient_phone: "081234567890" }).success,
    ).toBe(true);
    expect(
      createOrderSchema.safeParse({ ...baseOrder, recipient_phone: "08123" }).success,
    ).toBe(false);
    expect(
      createOrderSchema.safeParse({ ...baseOrder, recipient_phone: "0812-3456-7890" }).success,
    ).toBe(false);
    expect(
      createOrderSchema.safeParse({ ...baseOrder, recipient_phone: "0812abc789" }).success,
    ).toBe(false);
  });
});
