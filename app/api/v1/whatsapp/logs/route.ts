import { ForbiddenError } from "@/lib/errors";
import { hasPermission } from "@/lib/rbac";
import { ok } from "@/lib/response";
import { parseQuery } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { listWhatsAppLogsQuerySchema } from "@/modules/whatsapp/schema";
import { listWhatsAppLogsService } from "@/modules/whatsapp/service";

export const GET = withAuth(async (request, { user }) => {
  const canViewWa =
    hasPermission(user.permissions, "SALES", "view") ||
    hasPermission(user.permissions, "SCM", "view") ||
    hasPermission(user.permissions, "FINANCE", "view");

  if (!canViewWa) {
    throw new ForbiddenError("Anda tidak memiliki izin melihat riwayat notifikasi WhatsApp.");
  }

  const query = parseQuery(request, listWhatsAppLogsQuerySchema);
  const logs = await listWhatsAppLogsService(query);
  return ok(logs);
});
