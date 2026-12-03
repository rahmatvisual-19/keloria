import { AttendanceLocationStatus, AttendanceStatus } from "@/lib/types/domain";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export interface WibDateParts {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Format tanggal YYYY-MM-DD dalam zona waktu Asia/Jakarta */
  dateKey: string;
  /** Objek Date UTC midnight untuk kolom PostgreSQL `@db.Date` */
  attendanceDate: Date;
}

/**
 * Mengambil komponen tanggal & jam dalam zona waktu WIB (UTC+7 / Asia/Jakarta).
 */
export function getWibDateParts(date: Date = new Date()): WibDateParts {
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  const year = wib.getUTCFullYear();
  const month = wib.getUTCMonth() + 1;
  const day = wib.getUTCDate();
  const hours = wib.getUTCHours();
  const minutes = wib.getUTCMinutes();
  const seconds = wib.getUTCSeconds();
  const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    dateKey,
    attendanceDate: new Date(`${dateKey}T00:00:00.000Z`),
  };
}

/**
 * Mengubah string "HH:mm" menjadi total menit sejak 00:00.
 */
export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return 0;
  }
  return h * 60 + m;
}

/**
 * Menentukan status kedatangan berdasarkan jam masuk server (WIB) dan toleransi keterlambatan.
 * Contoh: jam masuk 08:00 + toleransi 30 menit -> hingga 08:30:59 masih dianggap `Hadir`.
 */
export function evaluateClockInStatus(
  clockInAt: Date,
  workStartTime: string,
  lateToleranceMinutes: number,
): Extract<AttendanceStatus, "Hadir" | "Terlambat"> {
  const wib = getWibDateParts(clockInAt);
  const clockInMinutes = wib.hours * 60 + wib.minutes;
  const deadlineMinutes = parseTimeToMinutes(workStartTime) + Math.max(0, lateToleranceMinutes);

  return clockInMinutes <= deadlineMinutes ? "Hadir" : "Terlambat";
}

/**
 * Mengecek apakah jam pulang lebih awal dari batas toleransi sebelum jam pulang.
 * Contoh: jam pulang 17:00 - toleransi 30 menit -> sebelum 16:30 dianggap pulang cepat.
 */
export function evaluateClockOutEarlyLeave(
  clockOutAt: Date,
  workEndTime: string,
  earlyLeaveToleranceMinutes: number,
): boolean {
  const wib = getWibDateParts(clockOutAt);
  const clockOutMinutes = wib.hours * 60 + wib.minutes;
  const minNormalMinutes = Math.max(
    0,
    parseTimeToMinutes(workEndTime) - Math.max(0, earlyLeaveToleranceMinutes),
  );

  return clockOutMinutes < minNormalMinutes;
}

/**
 * Menghitung jarak antara dua koordinat GPS dalam meter menggunakan rumus Haversine.
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const EARTH_RADIUS_M = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(EARTH_RADIUS_M * c);
}

export interface LocationEvaluationInput {
  lat?: number | null;
  lng?: number | null;
  officeLat?: number | null;
  officeLng?: number | null;
  radiusMeters: number;
}

export interface LocationEvaluationResult {
  distanceMeters: number | null;
  locationStatus: AttendanceLocationStatus;
}

/**
 * Evaluasi status lokasi GPS secara non-blocking:
 * - Jika GPS tidak aktif/ditolak -> `GPS_Tidak_Aktif`
 * - Jika titik lokasi kantor belum diset -> `Di_Area`
 * - Jika koordinat kantor diset -> bandingkan jarak terhadap `radiusMeters`
 */
export function evaluateLocationStatus(input: LocationEvaluationInput): LocationEvaluationResult {
  if (
    input.lat === null ||
    input.lat === undefined ||
    input.lng === null ||
    input.lng === undefined ||
    !Number.isFinite(input.lat) ||
    !Number.isFinite(input.lng)
  ) {
    return { distanceMeters: null, locationStatus: "GPS_Tidak_Aktif" };
  }

  if (
    input.officeLat === null ||
    input.officeLat === undefined ||
    input.officeLng === null ||
    input.officeLng === undefined ||
    !Number.isFinite(input.officeLat) ||
    !Number.isFinite(input.officeLng)
  ) {
    return { distanceMeters: null, locationStatus: "Di_Area" };
  }

  const distanceMeters = calculateDistanceMeters(
    input.lat,
    input.lng,
    input.officeLat,
    input.officeLng,
  );
  const locationStatus: AttendanceLocationStatus =
    distanceMeters <= Math.max(1, input.radiusMeters) ? "Di_Area" : "Luar_Area";

  return { distanceMeters, locationStatus };
}

