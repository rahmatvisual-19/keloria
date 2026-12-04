import { ForbiddenError, UnauthorizedError } from "./errors";
import { prisma } from "./prisma";
import {
  ModuleCode,
  PermissionAction,
  PermissionMatrix,
  RoleName,
  UserStatus,
} from "./types/domain";

const CACHE_TTL_MS = 30_000; // Cache singkat 30 detik di server

interface CacheEntry {
  matrix: PermissionMatrix;
  expiresAt: number;
}

const roleMatrixCache = new Map<number, CacheEntry>();

function createEmptyMatrix(): PermissionMatrix {
  return {
    SALES: { view: false, create: false, edit: false, delete: false },
    SCM: { view: false, create: false, edit: false, delete: false },
    FINANCE: { view: false, create: false, edit: false, delete: false },
    HR: { view: false, create: false, edit: false, delete: false },
  };
}

/**
 * Memuat matriks izin `role_permissions` untuk suatu `role_id` dari DB (dengan cache singkat).
 */
export async function getRolePermissions(roleId: number): Promise<PermissionMatrix> {
  const now = Date.now();
  const cached = roleMatrixCache.get(roleId);
  if (cached && now < cached.expiresAt) {
    return cached.matrix;
  }

  const rows = await prisma.rolePermission.findMany({
    where: { role_id: roleId },
    include: { module: true },
  });

  const matrix = createEmptyMatrix();
  for (const row of rows) {
    const code = row.module.module_code as ModuleCode;
    if (code in matrix) {
      matrix[code] = {
        view: row.can_view,
        create: row.can_create,
        edit: row.can_edit,
        delete: row.can_delete,
      };
    }
  }

  roleMatrixCache.set(roleId, { matrix, expiresAt: now + CACHE_TTL_MS });
  return matrix;
}

export interface UserPermissionOverrideRow {
  module_code: ModuleCode;
  can_view: boolean | null;
  can_create: boolean | null;
  can_edit: boolean | null;
  can_delete: boolean | null;
}

/**
 * Menggabungkan matriks default role dengan override `user_permissions`.
 * Role `Owner` selalu terkunci penuh dan tidak pernah terpengaruh override.
 */
export function applyPermissionOverrides(
  roleMatrix: PermissionMatrix,
  roleName: RoleName,
  overrides: UserPermissionOverrideRow[],
): PermissionMatrix {
  const merged = structuredClone(roleMatrix);
  if (roleName === "Owner" || overrides.length === 0) {
    return merged;
  }

  for (const ov of overrides) {
    if (!(ov.module_code in merged)) continue;
    if (ov.can_view !== null) merged[ov.module_code].view = ov.can_view;
    if (ov.can_create !== null) merged[ov.module_code].create = ov.can_create;
    if (ov.can_edit !== null) merged[ov.module_code].edit = ov.can_edit;
    if (ov.can_delete !== null) merged[ov.module_code].delete = ov.can_delete;
  }

  return merged;
}

/**
 * Memuat izin efektif user = `role_permissions` + `user_permissions` (untuk non-Owner).
 */
export async function getEffectiveUserPermissions(
  userId: number,
  roleId: number,
  roleName: RoleName,
): Promise<PermissionMatrix> {
  const roleMatrix = await getRolePermissions(roleId);
  if (roleName === "Owner") {
    return roleMatrix;
  }

  const overrides = await prisma.userPermission.findMany({
    where: { user_id: userId },
    include: { module: { select: { module_code: true } } },
  });

  return applyPermissionOverrides(
    roleMatrix,
    roleName,
    overrides.map((o) => ({
      module_code: o.module.module_code as ModuleCode,
      can_view: o.can_view,
      can_create: o.can_create,
      can_edit: o.can_edit,
      can_delete: o.can_delete,
    })),
  );
}

/**
 * Hapus cache RBAC setiap kali Owner mengubah matriks `role_permissions`.
 */
export function invalidateRbacCache(roleId?: number): void {
  if (roleId !== undefined) {
    roleMatrixCache.delete(roleId);
  } else {
    roleMatrixCache.clear();
  }
}

export function hasPermission(
  matrix: PermissionMatrix,
  moduleCode: ModuleCode,
  action: PermissionAction,
): boolean {
  return Boolean(matrix[moduleCode]?.[action]);
}

export interface AccessCheckTarget {
  role_name: RoleName;
  status: UserStatus;
  permissions: PermissionMatrix;
}

export interface AccessGuardOptions {
  roles?: RoleName[];
  permission?: [ModuleCode, PermissionAction];
}

/**
 * Fungsi murni pengecekan status akun + RBAC (dipakai oleh `withAuth` dan diuji di unit test).
 */
export function assertAccess(user: AccessCheckTarget, options: AccessGuardOptions = {}): void {
  if (user.status !== "Aktif") {
    throw new UnauthorizedError("Akun Anda berstatus Nonaktif. Hubungi Owner.");
  }

  if (options.roles && options.roles.length > 0) {
    if (!options.roles.includes(user.role_name)) {
      throw new ForbiddenError(
        `Akses ditolak. Fitur ini khusus untuk role: ${options.roles.join(", ")}.`,
      );
    }
  }

  if (options.permission) {
    const [moduleCode, action] = options.permission;
    if (!hasPermission(user.permissions, moduleCode, action)) {
      throw new ForbiddenError(
        `Anda tidak memiliki izin ${action.toUpperCase()} pada modul ${moduleCode}.`,
      );
    }
  }
}
