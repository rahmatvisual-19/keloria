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

export interface ModulePermissionFlags {
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
}

/**
 * Aturan berjenjang RBAC: jika `can_view` bernilai `false`,
 * maka `can_create`, `can_edit`, dan `can_delete` otomatis ikut dipaksa `false`.
 */
export function normalizePermissionFlags(flags: ModulePermissionFlags): ModulePermissionFlags {
  if (!flags.can_view) {
    return {
      can_view: false,
      can_create: false,
      can_edit: false,
      can_delete: false,
    };
  }
  return { ...flags };
}

export interface UserPermissionOverridePatch {
  can_view?: boolean | null;
  can_create?: boolean | null;
  can_edit?: boolean | null;
  can_delete?: boolean | null;
}

export interface NormalizedUserOverride {
  can_view: boolean | null;
  can_create: boolean | null;
  can_edit: boolean | null;
  can_delete: boolean | null;
  isEmpty: boolean;
}

/**
 * Menghitung nilai kolom `user_permissions` yang konsisten terhadap `roleDefault`
 * dan menegakkan aturan berjenjang: jika izin efektif `view` adalah `false`,
 * maka izin efektif `create`, `edit`, dan `delete` otomatis ikut `false`.
 */
export function resolveUserPermissionOverride(
  roleDefault: Record<PermissionAction, boolean>,
  existing: UserPermissionOverridePatch | null | undefined,
  patch: UserPermissionOverridePatch,
): NormalizedUserOverride {
  const merged = {
    can_view: patch.can_view !== undefined ? patch.can_view : (existing?.can_view ?? null),
    can_create: patch.can_create !== undefined ? patch.can_create : (existing?.can_create ?? null),
    can_edit: patch.can_edit !== undefined ? patch.can_edit : (existing?.can_edit ?? null),
    can_delete: patch.can_delete !== undefined ? patch.can_delete : (existing?.can_delete ?? null),
  };

  const effective = normalizePermissionFlags({
    can_view: merged.can_view ?? roleDefault.view,
    can_create: merged.can_create ?? roleDefault.create,
    can_edit: merged.can_edit ?? roleDefault.edit,
    can_delete: merged.can_delete ?? roleDefault.delete,
  });

  const can_view = effective.can_view === roleDefault.view ? null : effective.can_view;
  const can_create = effective.can_create === roleDefault.create ? null : effective.can_create;
  const can_edit = effective.can_edit === roleDefault.edit ? null : effective.can_edit;
  const can_delete = effective.can_delete === roleDefault.delete ? null : effective.can_delete;

  return {
    can_view,
    can_create,
    can_edit,
    can_delete,
    isEmpty: can_view === null && can_create === null && can_edit === null && can_delete === null,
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
      const normalized = normalizePermissionFlags({
        can_view: row.can_view,
        can_create: row.can_create,
        can_edit: row.can_edit,
        can_delete: row.can_delete,
      });
      matrix[code] = {
        view: normalized.can_view,
        create: normalized.can_create,
        edit: normalized.can_edit,
        delete: normalized.can_delete,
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
    if (!merged[ov.module_code].view) {
      merged[ov.module_code].create = false;
      merged[ov.module_code].edit = false;
      merged[ov.module_code].delete = false;
    }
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
