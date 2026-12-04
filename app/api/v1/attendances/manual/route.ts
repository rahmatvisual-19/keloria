import { ok } from "@/lib/response";
import { parseBody } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { manualAttendanceSchema } from "@/modules/attendance/schema";
import { recordManualAttendanceService } from "@/modules/attendance/service";

/**
 * POST /api/v1/attendances/manual
 * Catat atau perbarui status kehadiran pegawai (Izin / Sakit / Alpa) oleh Owner atau Manager/SDM.
 */
export const POST = withAuth(
  async (request, { user }) => {
    const body = await parseBody(request, manualAttendanceSchema);
    const saved = await recordManualAttendanceService(body, user.user_id, user);
    return ok(saved, "Status kehadiran pegawai berhasil disimpan.");
  },
  { roles: ["Owner", "Manager/SDM"] },
);

