import { z } from "zod";
import { paginationQuerySchema } from "@/lib/validate";

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_YYYYMMDD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_YYYYMM_REGEX = /^\d{4}-\d{2}$/;

export const clockAttendanceSchema = z.object({
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const manualAttendanceSchema = z.object({
  user_id: z.coerce.number().int().positive("Pegawai wajib dipilih."),
  attendance_date: z
    .string()
    .regex(DATE_YYYYMMDD_REGEX, "Format tanggal harus YYYY-MM-DD.")
    .optional(),
  status: z.enum(["Hadir", "Terlambat", "Izin", "Sakit", "Alpa"]),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const updateAttendanceSettingsSchema = z.object({
  work_start_time: z
    .string()
    .regex(TIME_HHMM_REGEX, "Format jam masuk harus HH:mm (contoh: 08:00)."),
  work_end_time: z
    .string()
    .regex(TIME_HHMM_REGEX, "Format jam pulang harus HH:mm (contoh: 17:00)."),
  late_tolerance_minutes: z.coerce.number().int().min(0).max(180),
  early_leave_tolerance_minutes: z.coerce.number().int().min(0).max(180),
  office_lat: z.number().min(-90).max(90).optional().nullable(),
  office_lng: z.number().min(-180).max(180).optional().nullable(),
  radius_meters: z.coerce.number().int().min(10).max(10000),
});

export const listMyAttendancesQuerySchema = paginationQuerySchema.extend({
  month: z.string().regex(MONTH_YYYYMM_REGEX, "Format bulan harus YYYY-MM.").optional(),
});

export const listTeamAttendancesQuerySchema = paginationQuerySchema.extend({
  date: z.string().regex(DATE_YYYYMMDD_REGEX, "Format tanggal harus YYYY-MM-DD.").optional(),
  month: z.string().regex(MONTH_YYYYMM_REGEX, "Format bulan harus YYYY-MM.").optional(),
  user_id: z.coerce.number().int().positive().optional(),
  status: z.enum(["Hadir", "Terlambat", "Izin", "Sakit", "Alpa"]).optional(),
});

export type ClockAttendanceInput = z.infer<typeof clockAttendanceSchema>;
export type ManualAttendanceInput = z.infer<typeof manualAttendanceSchema>;
export type UpdateAttendanceSettingsInput = z.infer<typeof updateAttendanceSettingsSchema>;
export type ListMyAttendancesQuery = z.infer<typeof listMyAttendancesQuerySchema>;
export type ListTeamAttendancesQuery = z.infer<typeof listTeamAttendancesQuerySchema>;

