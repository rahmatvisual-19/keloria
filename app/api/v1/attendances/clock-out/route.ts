import { ok } from "@/lib/response";
import { parseBody } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { clockAttendanceSchema } from "@/modules/attendance/schema";
import { clockOutService } from "@/modules/attendance/service";

/**
 * POST /api/v1/attendances/clock-out
 * Catat absen pulang berbasis waktu server WIB (semua role aktif).
 */
export const POST = withAuth(async (request, { user }) => {
  const body = await parseBody(request, clockAttendanceSchema);
  const updated = await clockOutService(user.user_id, body, user);
  return ok(updated, "Absen pulang berhasil dicatat.");
});

