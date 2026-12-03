import { ok } from "@/lib/response";
import { parseQuery } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { listTeamAttendancesQuerySchema } from "@/modules/attendance/schema";
import { listTeamAttendancesService } from "@/modules/attendance/service";

/**
 * GET /api/v1/attendances
 * Rekap absensi seluruh pegawai & PKL (khusus Owner & Manager/SDM).
 */
export const GET = withAuth(
  async (request) => {
    const query = parseQuery(request, listTeamAttendancesQuerySchema);
    const result = await listTeamAttendancesService(query);
    return ok(
      {
        settings: result.settings,
        items: result.items,
        summary: result.summary,
        meta: {
          page: result.page,
          limit: result.limit,
          total: result.total,
          total_pages: Math.max(1, Math.ceil(result.total / result.limit)),
        },
      },
      "Berhasil memuat rekap kehadiran tim.",
    );
  },
  { roles: ["Owner", "Manager/SDM"] },
);

