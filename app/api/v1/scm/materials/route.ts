import { created, ok } from "@/lib/response";
import { parseBody } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { createMaterialSchema } from "@/modules/scm/schema";
import { createMaterialService, listMaterialsService } from "@/modules/scm/service";

export const GET = withAuth(
  async (request) => {
    const includeInactive = request.nextUrl.searchParams.get("include_inactive") === "true";
    const items = await listMaterialsService({ includeInactive });
    return ok(items);
  },
  { permission: ["SCM", "view"] },
);

export const POST = withAuth(
  async (request, { user }) => {
    const body = await parseBody(request, createMaterialSchema);
    const saved = await createMaterialService(body, user);
    return created(saved, "Bahan baku berhasil ditambahkan.");
  },
  { permission: ["SCM", "create"] },
);
