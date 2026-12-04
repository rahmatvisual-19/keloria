import { ok } from "@/lib/response";
import { parseQuery } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { listAuditLogsQuerySchema } from "@/modules/users/schema";
import { listAuditLogsService } from "@/modules/users/service";

/**
 * GET /api/v1/users/logs (Owner-only)
 * Mengambil log aktivitas lintas modul dan riwayat sesi login.
 */
export const GET = withAuth(
  async (request) => {
    const query = parseQuery(request, listAuditLogsQuerySchema);
    const data = await listAuditLogsService(query);
    return ok(data, "Berhasil memuat log aktivitas dan sesi.");
  },
  { roles: ["Owner"] },
);

