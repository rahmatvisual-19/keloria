import { ok } from "@/lib/response";
import { parseQuery } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { listMyAttendancesQuerySchema } from "@/modules/attendance/schema";
import { getMyAttendancesService } from "@/modules/attendance/service";

/**
 * GET /api/v1/attendances/me
 * Status absensi hari ini & riwayat absensi milik pengguna yang sedang login (semua role aktif).
 */
export const GET = withAuth(async (request, { user }) => {
  const query = parseQuery(request, listMyAttendancesQuerySchema);
  const result = await getMyAttendancesService(user.user_id, query);
  return ok(
    {
      settings: result.settings,
      today: result.today,
      items: result.items,
      summary: result.summary,
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        total_pages: Math.max(1, Math.ceil(result.total / result.limit)),
      },
    },
    "Berhasil memuat data absensi Anda.",
  );
});

