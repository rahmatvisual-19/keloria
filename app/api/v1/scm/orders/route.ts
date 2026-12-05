import { ok } from "@/lib/response";
import { withAuth } from "@/lib/withAuth";
import { listScmOrdersService } from "@/modules/scm/service";

export const GET = withAuth(
  async () => {
    const items = await listScmOrdersService();
    return ok(items);
  },
  { permission: ["SCM", "view"] },
);
