import { created } from "@/lib/response";
import { parseBody } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { clockAttendanceSchema } from "@/modules/attendance/schema";
import { clockInService } from "@/modules/attendance/service";

/**
 * POST /api/v1/attendances/clock-in
 * Catat absen masuk berbasis waktu server WIB (semua role aktif).
 */
export const POST = withAuth(async (request, { user }) => {
  const body = await parseBody(request, clockAttendanceSchema);
  const saved = await clockInService(user.user_id, body, user);
  return created(saved, "Absen masuk berhasil dicatat.");
});

