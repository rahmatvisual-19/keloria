import { describe, expect, it } from "vitest";
import {
  isValidIndonesianPhone,
  optionalIndonesianPhoneSchema,
  requiredIndonesianPhoneSchema,
  validateIndonesianPhone,
} from "./phone";

describe("Validasi Nomor Telepon Indonesia (lib/phone.ts)", () => {
  it("menerima nomor seluler Indonesia 08 (10-13 digit) dan 628 (11-14 digit)", () => {
    for (const valid of [
      "0812345678",
      "081234567890",
      "0812345678901",
      "62812345678",
      "6281234567890",
      "62812345678901",
    ]) {
      expect(isValidIndonesianPhone(valid)).toBe(true);
      expect(validateIndonesianPhone(valid, true)).toBeNull();
      expect(requiredIndonesianPhoneSchema.safeParse(valid).success).toBe(true);
    }
  });

  it("menerima nomor telepon kantor/rumah Indonesia (kode area 0xx / 62xx)", () => {
    for (const valid of ["061456789", "0614567890", "02155512345", "62614567890"]) {
      expect(isValidIndonesianPhone(valid)).toBe(true);
      expect(optionalIndonesianPhoneSchema.safeParse(valid).success).toBe(true);
    }
  });

  it("menolak nomor yang terlalu pendek, terlalu panjang, awalan salah, atau mengandung non-angka", () => {
    for (const invalid of [
      "08123",
      "081234567",
      "08123456789012",
      "6281234567",
      "628123456789012",
      "123456789012",
      "001234567890",
      "0812-3456-7890",
      "+628123456789",
      "0812abc7890",
    ]) {
      expect(isValidIndonesianPhone(invalid)).toBe(false);
      expect(validateIndonesianPhone(invalid, false)).not.toBeNull();
      expect(optionalIndonesianPhoneSchema.safeParse(invalid).success).toBe(false);
      expect(requiredIndonesianPhoneSchema.safeParse(invalid).success).toBe(false);
    }
  });

  it("mengizinkan kosong/null pada skema opsional dan menolak kosong pada skema wajib", () => {
    expect(optionalIndonesianPhoneSchema.parse("")).toBeNull();
    expect(optionalIndonesianPhoneSchema.parse(null)).toBeNull();
    expect(validateIndonesianPhone("", false)).toBeNull();
    expect(validateIndonesianPhone("", true)).not.toBeNull();
    expect(requiredIndonesianPhoneSchema.safeParse("").success).toBe(false);
  });
});
