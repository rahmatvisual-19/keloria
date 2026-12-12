import { describe, expect, it } from "vitest";
import { BadRequestError } from "@/lib/errors";
import {
  AUTO_COMPLETE_SHIPPED_DAYS,
  assertShipmentPaymentGuard,
  assertValidOrderTransition,
  assertValidPoTransition,
  calculateBomRequirements,
  getShippedAutoCompleteCutoff,
  getShippedDurationInfo,
  isEligibleBomOrderStatus,
  isShippedOrderOverdue,
} from "./rules";

describe("Aturan Bisnis Modul SCM (modules/scm/rules.ts)", () => {
  it("menghitung agregasi kebutuhan bahan baku (BOM) dari beberapa item produk", () => {
    const result = calculateBomRequirements([
      {
        qty: 20,
        bom: [
          {
            material_id: 1,
            material_name: "Bahan Baku Utama A",
            unit: "kg",
            default_cost: "45000.00",
            qty_per_unit: 0.5,
          },
          {
            material_id: 5,
            material_name: "Pouch 250g",
            unit: "pcs",
            default_cost: "2200.00",
            qty_per_unit: 1,
          },
        ],
      },
      {
        qty: 10,
        bom: [
          {
            material_id: 1,
            material_name: "Bahan Baku Utama A",
            unit: "kg",
            default_cost: "45000.00",
            qty_per_unit: 0.25,
          },
        ],
      },
    ]);

    const matA = result.find((r) => r.material_id === 1);
    const pouch = result.find((r) => r.material_id === 5);

    expect(matA?.total_qty).toBe(12.5); // 20*0.5 + 10*0.25
    expect(matA?.estimated_subtotal).toBe("562500.00");
    expect(pouch?.total_qty).toBe(20);
    expect(pouch?.estimated_subtotal).toBe("44000.00");
  });

  it("menolak lompat tahap atau mundur pada alur produksi B2B dan B2C", () => {
    // B2B valid berurutan
    expect(() => assertValidOrderTransition("PO_Besar", "DP_Lunas", "Produksi")).not.toThrow();
    expect(() => assertValidOrderTransition("PO_Besar", "Karantina", "Siap_Kirim")).not.toThrow();

    // B2B belum DP -> ditolak
    expect(() =>
      assertValidOrderTransition("PO_Besar", "Menunggu_Pembayaran", "Produksi"),
    ).toThrow(BadRequestError);

    // B2B lompat tahap -> ditolak
    expect(() => assertValidOrderTransition("PO_Besar", "DP_Lunas", "Packing")).toThrow(
      BadRequestError,
    );

    // B2B mundur tahap -> ditolak
    expect(() => assertValidOrderTransition("PO_Besar", "Packing", "Produksi")).toThrow(
      BadRequestError,
    );

    // B2C valid (tanpa Produksi/Karantina)
    expect(() =>
      assertValidOrderTransition("Online", "Menunggu_Pembayaran", "Packing"),
    ).not.toThrow();
    expect(() => assertValidOrderTransition("Online", "Packing", "Siap_Kirim")).not.toThrow();
    expect(() => assertValidOrderTransition("Online", "Packing", "Karantina")).toThrow(
      BadRequestError,
    );
  });

  it("memblokir status Dikirim bila pelunasan belum Lunas", () => {
    expect(() => assertShipmentPaymentGuard("Dikirim", false)).toThrow(
      "Pelunasan belum terverifikasi",
    );
    expect(() => assertShipmentPaymentGuard("Dikirim", true)).not.toThrow();
    expect(() => assertShipmentPaymentGuard("Siap_Kirim", false)).not.toThrow();
  });

  it("memastikan transisi status PO supplier hanya Dipesan -> Diterima -> Selesai", () => {
    expect(() => assertValidPoTransition("Dipesan", "Diterima")).not.toThrow();
    expect(() => assertValidPoTransition("Diterima", "Selesai")).not.toThrow();
    expect(() => assertValidPoTransition("Dipesan", "Selesai")).toThrow(BadRequestError);
    expect(() => assertValidPoTransition("Selesai", "Diterima")).toThrow(BadRequestError);
  });

  it("hanya mengizinkan status DP_Lunas dan Produksi pada Kalkulator BOM & PO Supplier", () => {
    expect(isEligibleBomOrderStatus("DP_Lunas")).toBe(true);
    expect(isEligibleBomOrderStatus("Produksi")).toBe(true);

    expect(isEligibleBomOrderStatus("Menunggu_Pembayaran")).toBe(false);
    expect(isEligibleBomOrderStatus("Packing")).toBe(false);
    expect(isEligibleBomOrderStatus("Karantina")).toBe(false);
    expect(isEligibleBomOrderStatus("Siap_Kirim")).toBe(false);
    expect(isEligibleBomOrderStatus("Dikirim")).toBe(false);
    expect(isEligibleBomOrderStatus("Selesai")).toBe(false);
    expect(isEligibleBomOrderStatus("Dibatalkan")).toBe(false);
  });

  it("mendeteksi batas auto-complete 14 hari dan menghitung durasi pengiriman secara akurat", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const cutoff = getShippedAutoCompleteCutoff(now);
    expect(cutoff.toISOString()).toBe("2026-12-06T12:00:00.000Z");
    expect(AUTO_COMPLETE_SHIPPED_DAYS).toBe(14);

    // Tepat 14 hari & >14 hari -> overdue
    expect(isShippedOrderOverdue("2026-12-06T12:00:00.000Z", now)).toBe(true);
    expect(isShippedOrderOverdue("2026-12-05T00:00:00.000Z", now)).toBe(true);

    // Kurang dari 14 hari atau null -> belum overdue
    expect(isShippedOrderOverdue("2026-12-06T12:00:01.000Z", now)).toBe(false);
    expect(isShippedOrderOverdue(null, now)).toBe(false);
    expect(isShippedOrderOverdue("invalid-date", now)).toBe(false);

    // Info durasi Kanban
    expect(getShippedDurationInfo("2026-12-20T09:00:00.000Z", now)).toEqual({
      daysShipped: 0,
      daysRemaining: 14,
      isOverdue: false,
    });
    expect(getShippedDurationInfo("2026-12-17T10:00:00.000Z", now)).toEqual({
      daysShipped: 3,
      daysRemaining: 11,
      isOverdue: false,
    });
    expect(getShippedDurationInfo("2026-12-06T12:00:00.000Z", now)).toEqual({
      daysShipped: 14,
      daysRemaining: 0,
      isOverdue: true,
    });
    expect(getShippedDurationInfo(null, now)).toBeNull();
  });
});
