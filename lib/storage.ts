import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getEnv } from "./env";
import { AppError, BadRequestError, NotFoundError } from "./errors";

export const MAX_PROOF_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_MIME_TO_EXT: Record<string, string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "application/pdf": [".pdf"],
};

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
};

export interface ProofFileValidationInput {
  name: string;
  type: string;
  size: number;
}

/**
 * Validasi ketat bukti bayar: ekstensi, MIME type, dan ukuran maks 2 MB.
 */
export function validateProofFileMeta(file: ProofFileValidationInput): string {
  if (file.size <= 0) {
    throw new BadRequestError("Berkas bukti pembayaran kosong.");
  }
  if (file.size > MAX_PROOF_FILE_BYTES) {
    throw new BadRequestError("Ukuran berkas bukti pembayaran maksimal 2 MB.");
  }

  const ext = path.extname(file.name || "").toLowerCase();
  const allowedExts = ALLOWED_MIME_TO_EXT[file.type];

  if (!allowedExts || !allowedExts.includes(ext)) {
    throw new BadRequestError(
      "Format bukti pembayaran tidak didukung. Hanya file .jpg, .jpeg, .png, atau .pdf yang diizinkan.",
    );
  }

  return ext;
}

export function normalizeStorageKey(storedKey: string): string {
  const cleaned = storedKey.replaceAll("\\", "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..")) {
    throw new BadRequestError("Kunci berkas penyimpanan tidak valid.");
  }
  return cleaned;
}

function encodeObjectPath(key: string): string {
  return normalizeStorageKey(key)
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function assertSupabaseStorageConfig() {
  const { supabaseUrl, supabaseServiceRoleKey, supabaseStorageBucket } = getEnv();
  if (!supabaseUrl || !supabaseServiceRoleKey || !supabaseStorageBucket) {
    throw new AppError(
      "Konfigurasi Supabase Storage belum lengkap (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET).",
      500,
      "STORAGE_NOT_CONFIGURED",
    );
  }
  return { supabaseUrl, supabaseServiceRoleKey, supabaseStorageBucket };
}

function buildSupabaseAuthHeaders(serviceRoleKey: string): Record<string, string> {
  if (serviceRoleKey.startsWith("sb_secret_") || serviceRoleKey.startsWith("sb_publishable_")) {
    return { apikey: serviceRoleKey };
  }
  return {
    Authorization: `Bearer ${serviceRoleKey}`,
    apikey: serviceRoleKey,
  };
}

function resolveSafeUploadPath(storedKey: string): string {
  const { uploadDir } = getEnv();
  const baseDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), uploadDir);
  const safeName = path.basename(storedKey);
  const fullPath = path.resolve(/*turbopackIgnore: true*/ baseDir, safeName);

  if (!fullPath.startsWith(baseDir)) {
    throw new BadRequestError("Path berkas tidak valid.");
  }
  return fullPath;
}

async function saveToSupabaseStorage(
  objectKey: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  const { supabaseUrl, supabaseServiceRoleKey, supabaseStorageBucket } =
    assertSupabaseStorageConfig();

  const endpoint = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(supabaseStorageBucket)}/${encodeObjectPath(objectKey)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      ...buildSupabaseAuthHeaders(supabaseServiceRoleKey),
      "Content-Type": contentType,
      "x-upsert": "false",
    },
    body: new Uint8Array(buffer),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    if (errText.toLowerCase().includes("bucket") && errText.toLowerCase().includes("not found")) {
      throw new AppError(
        `Bucket Supabase Storage '${supabaseStorageBucket}' belum dibuat. Buat private bucket tersebut di Supabase Dashboard → Storage.`,
        500,
        "STORAGE_BUCKET_NOT_FOUND",
      );
    }
    throw new AppError(
      `Gagal mengunggah bukti pembayaran ke Supabase Storage (${response.status}).`,
      502,
      "STORAGE_UPLOAD_FAILED",
    );
  }

  return objectKey;
}

async function readFromSupabaseStorage(storedKey: string): Promise<{
  buffer: Buffer;
  contentType: string;
  filename: string;
}> {
  const { supabaseUrl, supabaseServiceRoleKey, supabaseStorageBucket } =
    assertSupabaseStorageConfig();

  const cleanKey = normalizeStorageKey(storedKey);
  const endpoint = `${supabaseUrl}/storage/v1/object/authenticated/${encodeURIComponent(supabaseStorageBucket)}/${encodeObjectPath(cleanKey)}`;

  const response = await fetch(endpoint, {
    method: "GET",
    headers: buildSupabaseAuthHeaders(supabaseServiceRoleKey),
    cache: "no-store",
  });

  if (response.status === 404 || response.status === 400) {
    throw new NotFoundError("Berkas bukti pembayaran tidak ditemukan di Supabase Storage.");
  }

  if (!response.ok) {
    throw new AppError(
      `Gagal membaca berkas dari Supabase Storage (${response.status}).`,
      502,
      "STORAGE_READ_FAILED",
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  const filename = path.posix.basename(cleanKey);
  const ext = path.extname(filename).toLowerCase();
  const contentType =
    response.headers.get("content-type") || EXT_TO_MIME[ext] || "application/octet-stream";

  return {
    buffer: Buffer.from(arrayBuffer),
    contentType,
    filename,
  };
}

/**
 * Menyimpan bukti pembayaran ke Supabase Storage (private bucket) atau disk lokal (fallback).
 */
export async function saveProofFile(file: File): Promise<string> {
  const ext = validateProofFileMeta({
    name: file.name,
    type: file.type,
    size: file.size,
  });

  const buffer = Buffer.from(await file.arrayBuffer());
  const { storageDriver, uploadDir } = getEnv();
  const randomName = `${crypto.randomUUID()}${ext}`;

  if (storageDriver === "local") {
    const baseDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), uploadDir);
    await fs.mkdir(baseDir, { recursive: true });
    const fullPath = path.resolve(/*turbopackIgnore: true*/ baseDir, randomName);
    await fs.writeFile(fullPath, buffer);
    return randomName;
  }

  const objectKey = `proofs/${randomName}`;
  return saveToSupabaseStorage(objectKey, buffer, file.type);
}

/**
 * Membaca berkas bukti pembayaran untuk endpoint unduh terautentikasi.
 */
export async function readProofFile(storedKey: string): Promise<{
  buffer: Buffer;
  contentType: string;
  filename: string;
}> {
  const { storageDriver } = getEnv();

  if (storageDriver === "local") {
    const fullPath = resolveSafeUploadPath(storedKey);
    try {
      const buffer = await fs.readFile(fullPath);
      const filename = path.basename(fullPath);
      const ext = path.extname(filename).toLowerCase();
      const contentType = EXT_TO_MIME[ext] ?? "application/octet-stream";
      return { buffer, contentType, filename };
    } catch {
      throw new NotFoundError("Berkas bukti pembayaran tidak ditemukan di penyimpanan.");
    }
  }

  return readFromSupabaseStorage(storedKey);
}

export interface PoPaymentProofMeta {
  po_id: number;
  proof_file_path: string;
  payment_method: string;
  proof_note: string | null;
  payment_date: string;
  verified_by_name: string;
}

/**
 * Menyimpan metadata bukti pembayaran PO Supplier ke storage yang sama dengan bukti bayar.
 */
export async function savePoProofMeta(meta: PoPaymentProofMeta): Promise<void> {
  const { storageDriver, uploadDir } = getEnv();
  const fileName = `po-proof-${meta.po_id}.json`;
  const buffer = Buffer.from(JSON.stringify(meta), "utf-8");

  if (storageDriver === "local") {
    const baseDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), uploadDir);
    await fs.mkdir(baseDir, { recursive: true });
    const fullPath = path.resolve(/*turbopackIgnore: true*/ baseDir, fileName);
    await fs.writeFile(fullPath, buffer);
    return;
  }

  await saveToSupabaseStorage(`proofs/${fileName}`, buffer, "application/json");
}

/**
 * Membaca metadata bukti pembayaran PO Supplier (mengembalikan null jika belum ada).
 */
export async function readPoProofMeta(poId: number): Promise<PoPaymentProofMeta | null> {
  const { storageDriver } = getEnv();
  const fileName = `po-proof-${poId}.json`;

  try {
    if (storageDriver === "local") {
      const fullPath = resolveSafeUploadPath(fileName);
      const raw = await fs.readFile(fullPath, "utf-8");
      return JSON.parse(raw) as PoPaymentProofMeta;
    }

    const res = await readFromSupabaseStorage(`proofs/${fileName}`);
    return JSON.parse(res.buffer.toString("utf-8")) as PoPaymentProofMeta;
  } catch {
    return null;
  }
}
