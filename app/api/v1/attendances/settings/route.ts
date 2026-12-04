import { ok } from "@/lib/response";
import { parseBody } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { updateAttendanceSettingsSchema } from "@/modules/attendance/schema";
import {
  getAttendanceSettingsService,
  updateAttendanceSettingsService,
} from "@/modules/attendance/service";

/**
 * GET /api/v1/attendances/settings
 * Pengaturan jam kerja, toleransi, dan koordinat kantor (semua role aktif).
 */
export const GET = withAuth(async () => {
  const settings = await getAttendanceSettingsService();
  return ok(settings, "Berhasil memuat pengaturan absensi.");
});

/**
 * PATCH /api/v1/attendances/settings
 * Perbarui pengaturan jam kerja & toleransi (khusus Owner & Manager/SDM).
 */
export const PATCH = withAuth(
  async (request, { user }) => {
    const body = await parseBody(request, updateAttendanceSettingsSchema);
    const updated = await updateAttendanceSettingsService(body, user);
    return ok(updated, "Pengaturan absensi berhasil diperbarui.");
  },
  { roles: ["Owner", "Manager/SDM"] },
);

