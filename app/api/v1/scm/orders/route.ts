import { ok } from "@/lib/response";
import { withAuth } from "@/lib/withAuth";
import { listScmOrdersService } from "@/modules/scm/service";

export const GET = withAuth(
  async (_request, { user }) => {
    const items = await listScmOrdersService(user.user_id);
    return ok(items);
  },
  { permission: ["SCM", "view"] },
);
