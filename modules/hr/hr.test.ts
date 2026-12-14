import { describe, expect, it } from "vitest";
import { BadRequestError, ConflictError, ForbiddenError } from "@/lib/errors";
import { createUserSchema, updateUserSchema } from "@/modules/users/schema";
import {
  assertNoDuplicatePayrollPeriod,
  assertPayrollImmutable,
  computePayrollNet,
  isPayrollPeriodUniqueType,
  resolveEmployeeCreationPolicy,
  sanitizeEmployeeForRole,
} from "./rules";
import { createEmployeeSchema, updateEmployeeNonSensitiveSchema } from "./schema";

describe("Aturan Bisnis Modul HR (modules/hr/rules.ts)", () => {
  it("menyembunyikan base_salary untuk non-Owner (Manager/SDM) dan menampilkannya bagi Owner", () => {
    const raw = {
      user_id: 3,
      full_name: "Budi Santoso",
      base_salary: "3200000.00",
    };

    const forOwner = sanitizeEmployeeForRole(raw, "Owner");
    const forManager = sanitizeEmployeeForRole(raw, "Manager/SDM");

    expect(forOwner.base_salary).toBe("3200000.00");
    expect("base_salary" in forManager).toBe(false);
  });

  it("menghitung net_amount = gross_amount - kasbon_deduction dan menolak potongan melebihi bruto", () => {
    const res = computePayrollNet("800000.00", "150000.00");
    expect(res.net_amount).toBe("650000.00");

    expect(() => computePayrollNet("500000.00", "600000.00")).toThrow(BadRequestError);
    expect(() => computePayrollNet("0.00", "0.00")).toThrow(BadRequestError);
  });

  it("menerapkan delegasi terbatas Manager/SDM: hanya Pegawai/Anak PKL dengan base_salary dipaksa 0.00", () => {
    // Manager/SDM boleh tambah Pegawai & Anak PKL, tapi base_salary selalu 0.00
    const res = resolveEmployeeCreationPolicy({
      actorRole: "Manager/SDM",
      targetRole: "Pegawai",
      employmentType: "Tetap",
      requestedBaseSalary: "5000000.00",
    });
    expect(res.base_salary).toBe("0.00");

    // Manager/SDM ditolak (403) membuat Owner atau Manager/SDM
    expect(() =>
      resolveEmployeeCreationPolicy({
        actorRole: "Manager/SDM",
        targetRole: "Owner",
        employmentType: "Tetap",
      }),
    ).toThrow(ForbiddenError);

    expect(() =>
      resolveEmployeeCreationPolicy({
        actorRole: "Manager/SDM",
        targetRole: "Manager/SDM",
        employmentType: "Tetap",
      }),
    ).toThrow(ForbiddenError);

    // Role Anak PKL wajib employmentType = PKL
    expect(() =>
      resolveEmployeeCreationPolicy({
        actorRole: "Owner",
        targetRole: "Anak PKL",
        employmentType: "Tetap",
      }),
    ).toThrow(BadRequestError);

    // Owner boleh set base_salary penuh
    const ownerRes = resolveEmployeeCreationPolicy({
      actorRole: "Owner",
      targetRole: "Manager/SDM",
      employmentType: "Tetap",
      requestedBaseSalary: "4800000",
    });
    expect(ownerRes.base_salary).toBe("4800000.00");
  });

  it("menolak penghapusan histori penggajian agar riwayat keuangan tetap utuh", () => {
    expect(() => assertPayrollImmutable()).toThrow(BadRequestError);
  });

  it("menolak duplikat Gaji Bulanan & Upah Mingguan pada periode sama, tetapi mengizinkan Kasbon berulang", () => {
    expect(isPayrollPeriodUniqueType("Gaji_Bulanan")).toBe(true);
    expect(isPayrollPeriodUniqueType("Upah_Mingguan")).toBe(true);
    expect(isPayrollPeriodUniqueType("Kasbon")).toBe(false);

    expect(() =>
      assertNoDuplicatePayrollPeriod({
        exists: true,
        employeeName: "Budi Santoso",
        paymentType: "Gaji_Bulanan",
        periodLabel: "Desember 2026",
      }),
    ).toThrow(ConflictError);

    expect(() =>
      assertNoDuplicatePayrollPeriod({
        exists: true,
        employeeName: "Budi Santoso",
        paymentType: "Upah_Mingguan",
        periodLabel: "Minggu 2 — Desember 2026",
      }),
    ).toThrow(ConflictError);

    expect(() =>
      assertNoDuplicatePayrollPeriod({
        exists: true,
        employeeName: "Budi Santoso",
        paymentType: "Kasbon",
        periodLabel: "Desember 2026",
      }),
    ).not.toThrow();
  });

  it("membatasi nomor telepon pada schema HR dan Users hanya boleh angka (0-9) atau kosong", () => {
    expect(updateEmployeeNonSensitiveSchema.safeParse({ phone: "081234567890" }).success).toBe(
      true,
    );
    expect(updateEmployeeNonSensitiveSchema.safeParse({ phone: "" }).success).toBe(true);
    expect(updateEmployeeNonSensitiveSchema.safeParse({ phone: "0812abc789" }).success).toBe(false);
    expect(updateEmployeeNonSensitiveSchema.safeParse({ phone: "0812-3456-7890" }).success).toBe(
      false,
    );

    expect(
      createEmployeeSchema.safeParse({
        role_name: "Pegawai",
        full_name: "Siti Rahma",
        phone: "081234567890",
        employment_type: "Tetap",
        pay_scheme: "Bulanan",
        username: "siti.rahma",
        password: "password123",
      }).success,
    ).toBe(true);

    expect(
      createEmployeeSchema.safeParse({
        role_name: "Pegawai",
        full_name: "Siti Rahma",
        phone: "0812huruf99",
        employment_type: "Tetap",
        pay_scheme: "Bulanan",
        username: "siti.rahma",
        password: "password123",
      }).success,
    ).toBe(false);

    expect(updateUserSchema.safeParse({ phone: "085712345678" }).success).toBe(true);
    expect(updateUserSchema.safeParse({ phone: "abc123" }).success).toBe(false);
    expect(
      createUserSchema.safeParse({
        role_id: 3,
        full_name: "Andi Wijaya",
        phone: "0812-abc",
        employment_type: "Tetap",
        pay_scheme: "Mingguan",
        username: "andi.wijaya",
        password: "password123",
      }).success,
    ).toBe(false);
  });

  it("menolak tanggal selesai yang lebih awal dari tanggal mulai kerja pada schema HR & Users", () => {
    expect(
      updateEmployeeNonSensitiveSchema.safeParse({
        start_date: "2026-12-14",
        end_date: "2026-12-01",
      }).success,
    ).toBe(false);

    expect(
      updateEmployeeNonSensitiveSchema.safeParse({
        start_date: "2026-12-14",
        end_date: "2026-12-14",
      }).success,
    ).toBe(true);

    expect(
      updateUserSchema.safeParse({
        start_date: "2026-12-14",
        end_date: "2026-11-30",
      }).success,
    ).toBe(false);
  });
});
