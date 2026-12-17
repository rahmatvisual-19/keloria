import { z } from "zod";

/**
 * Validasi nomor telepon Indonesia (hanya digit 0-9):
 * - Seluler / HP: awalan `08` (10–13 digit) atau `628` (11–14 digit)
 * - Telepon rumah / kantor (PSTN): awalan `0[2-79]` (9–12 digit) atau `62[2-79]` (10–13 digit)
 */
export const INDONESIAN_PHONE_REGEX =
  /^(?:08\d{8,11}|628\d{8,11}|0[2-79]\d{7,10}|62[2-79]\d{7,10})$/;

export const INDONESIAN_PHONE_MAX_DIGITS = 14;

export const INDONESIAN_PHONE_ERROR_MESSAGE =
  "Nomor telepon tidak valid. Gunakan angka format Indonesia (mis. 08xxxxxxxxxx 10–13 digit atau 628xxxxxxxxxx 11–14 digit).";

export function isValidIndonesianPhone(raw: string): boolean {
  const trimmed = raw.trim();
  return INDONESIAN_PHONE_REGEX.test(trimmed);
}

export function validateIndonesianPhone(raw: string, required = false): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return required ? "Nomor telepon wajib diisi." : null;
  }
  if (!/^\d+$/.test(trimmed)) {
    return "Nomor telepon hanya boleh berisi angka (0-9).";
  }
  if (!INDONESIAN_PHONE_REGEX.test(trimmed)) {
    return INDONESIAN_PHONE_ERROR_MESSAGE;
  }
  return null;
}

export const optionalIndonesianPhoneSchema = z
  .string()
  .trim()
  .max(INDONESIAN_PHONE_MAX_DIGITS, `Nomor telepon maksimal ${INDONESIAN_PHONE_MAX_DIGITS} digit.`)
  .refine((val) => val === "" || /^\d+$/.test(val), {
    message: "Nomor telepon hanya boleh berisi angka (0-9).",
  })
  .refine((val) => val === "" || INDONESIAN_PHONE_REGEX.test(val), {
    message: INDONESIAN_PHONE_ERROR_MESSAGE,
  })
  .transform((val) => (val === "" ? null : val))
  .optional()
  .nullable();

export const requiredIndonesianPhoneSchema = z
  .string()
  .trim()
  .min(1, "Nomor telepon wajib diisi.")
  .max(INDONESIAN_PHONE_MAX_DIGITS, `Nomor telepon maksimal ${INDONESIAN_PHONE_MAX_DIGITS} digit.`)
  .regex(/^\d+$/, "Nomor telepon hanya boleh berisi angka (0-9).")
  .regex(INDONESIAN_PHONE_REGEX, INDONESIAN_PHONE_ERROR_MESSAGE);
