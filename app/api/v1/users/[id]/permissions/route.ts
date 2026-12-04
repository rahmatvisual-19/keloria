import { ok } from "@/lib/response";
import { parseBody, parseParams } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { updateUserPermissionSchema, userIdParamSchema } from "@/modules/users/schema";
import {
  getUserPermissionsService,
  resetUserPermissionsService,
  upsertUserPermissionService,
} from "@/modules/users/service";

/**
 * GET /api/v1/users/:id/permissions (Owner-only)
 */
export const GET = withAuth<{ id: string }>(
  async (_request, { params }) => {
    const { id } = parseParams(await params, userIdParamSchema);
    const data = await getUserPermissionsService(id);
    return ok(data, "Berhasil memuat izin khusus pengguna.");
  },
  { roles: ["Owner"] },
);

/**
 * PATCH /api/v1/users/:id/permissions (Owner-only)
 */
export const PATCH = withAuth<{ id: string }>(
  async (request, { params, user }) => {
    const { id } = parseParams(await params, userIdParamSchema);
    const body = await parseBody(request, updateUserPermissionSchema);
    const data = await upsertUserPermissionService(id, body, user);
    return ok(data, "Izin khusus pengguna berhasil diperbarui.");
  },
  { roles: ["Owner"] },
);

/**
 * DELETE /api/v1/users/:id/permissions (Owner-only)
 */
export const DELETE = withAuth<{ id: string }>(
  async (_request, { params, user }) => {
    const { id } = parseParams(await params, userIdParamSchema);
    const data = await resetUserPermissionsService(id, user);
    return ok(data, "Izin khusus pengguna berhasil direset ke default role.");
  },
  { roles: ["Owner"] },
);

