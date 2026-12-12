import { Prisma } from "@prisma/client";
import { recordActivityLog } from "@/lib/activity-log";
import { hashPassword } from "@/lib/auth";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { toDecimalString } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import {
  applyPermissionOverrides,
  getRolePermissions,
  invalidateRbacCache,
  normalizePermissionFlags,
  resolveUserPermissionOverride,
} from "@/lib/rbac";
import { ModuleCode, RoleName } from "@/lib/types/domain";
import {
  findAllRolesWithPermissions,
  findRoleById,
  findUserByIdSafe,
  findUsersPaginated,
  SAFE_USER_SELECT,
} from "./repository";
import {
  CreateUserInput,
  ListAuditLogsQuery,
  ListUsersQuery,
  ResetPasswordInput,
  UpdateRolePermissionInput,
  UpdateUserInput,
  UpdateUserPermissionInput,
} from "./schema";

export interface UserActorMeta {
  user_id: number;
  full_name: string;
  role_name: string;
}

function formatDateKey(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

function serializeUser<
  T extends {
    base_salary: Prisma.Decimal;
    start_date: Date | null;
    end_date: Date | null;
    role: { role_name: string };
    _count?: { user_permissions: number };
  },
>(user: T) {
  return {
    user_id: (user as unknown as { user_id: number }).user_id,
    role_id: (user as unknown as { role_id: number }).role_id,
    full_name: (user as unknown as { full_name: string }).full_name,
    phone: (user as unknown as { phone: string | null }).phone,
    employment_type: (user as unknown as { employment_type: string }).employment_type,
    pay_scheme: (user as unknown as { pay_scheme: string }).pay_scheme,
    username: (user as unknown as { username: string }).username,
    status: (user as unknown as { status: string }).status,
    last_login: (user as unknown as { last_login: Date | null }).last_login,
    created_at: (user as unknown as { created_at: Date }).created_at,
    updated_at: (user as unknown as { updated_at: Date }).updated_at,
    role: user.role,
    role_name: user.role.role_name,
    base_salary: toDecimalString(user.base_salary.toString()),
    start_date: formatDateKey(user.start_date),
    end_date: formatDateKey(user.end_date),
    has_permission_override: Boolean(user._count && user._count.user_permissions > 0),
  };
}

export async function listUsersService(query: ListUsersQuery) {
  const where: Prisma.UserWhereInput = {
    ...(query.role_id ? { role_id: query.role_id } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { full_name: { contains: query.search, mode: "insensitive" } },
            { username: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const { items, total } = await findUsersPaginated({ where, skip, take: query.limit });

  return {
    items: items.map(serializeUser),
    total,
    page: query.page,
    limit: query.limit,
  };
}

export async function getUserDetailService(userId: number) {
  const user = await findUserByIdSafe(userId);
  if (!user) {
    throw new NotFoundError("Pengguna tidak ditemukan.");
  }
  return serializeUser(user);
}

export async function createUserService(input: CreateUserInput, actor?: UserActorMeta) {
  const role = await findRoleById(input.role_id);
  if (!role) {
    throw new BadRequestError("Role yang dipilih tidak ditemukan.");
  }

  // Aturan desain #4: jika role = Anak PKL, employment_type wajib PKL
  if (role.role_name === "Anak PKL" && input.employment_type !== "PKL") {
    throw new BadRequestError("Untuk role Anak PKL, tipe pekerja (employment_type) wajib 'PKL'.");
  }

  const existingUsername = await prisma.user.findUnique({
    where: { username: input.username },
    select: { user_id: true },
  });
  if (existingUsername) {
    throw new ConflictError(`Username '${input.username}' sudah digunakan.`);
  }

  const passwordHash = await hashPassword(input.password);

  const created = await prisma.$transaction(async (tx) => {
    const saved = await tx.user.create({
      data: {
        role_id: input.role_id,
        full_name: input.full_name,
        phone: input.phone ?? null,
        employment_type: input.employment_type,
        pay_scheme: input.pay_scheme,
        base_salary: toDecimalString(input.base_salary),
        start_date: input.start_date ? new Date(`${input.start_date}T00:00:00.000Z`) : null,
        end_date: input.end_date ? new Date(`${input.end_date}T00:00:00.000Z`) : null,
        username: input.username,
        password_hash: passwordHash,
        status: input.status,
      },
      select: SAFE_USER_SELECT,
    });

    if (actor) {
      await recordActivityLog(
        {
          userId: actor.user_id,
          actorName: actor.full_name,
          actorRole: actor.role_name,
          moduleCode: "USERS",
          action: "CREATE",
          entityRef: saved.username,
          description: `Menambahkan akun pengguna ${saved.full_name} dengan role ${role.role_name}.`,
        },
        tx,
      );
    }

    return saved;
  });

  return serializeUser(created);
}

export async function updateUserService(
  userId: number,
  input: UpdateUserInput,
  actorUserId: number,
  actor?: UserActorMeta,
) {
  const existing = await findUserByIdSafe(userId);
  if (!existing) {
    throw new NotFoundError("Pengguna tidak ditemukan.");
  }

  if (userId === actorUserId && input.status === "Nonaktif") {
    throw new BadRequestError("Anda tidak dapat menonaktifkan akun Anda sendiri.");
  }

  const targetRoleId = input.role_id ?? existing.role_id;
  const targetRole = await findRoleById(targetRoleId);
  if (!targetRole) {
    throw new BadRequestError("Role yang dipilih tidak ditemukan.");
  }

  const targetEmployment = input.employment_type ?? existing.employment_type;
  if (targetRole.role_name === "Anak PKL" && targetEmployment !== "PKL") {
    throw new BadRequestError("Untuk role Anak PKL, tipe pekerja (employment_type) wajib 'PKL'.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.user.update({
      where: { user_id: userId },
      data: {
        ...(input.role_id !== undefined ? { role_id: input.role_id } : {}),
        ...(input.full_name !== undefined ? { full_name: input.full_name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.employment_type !== undefined ? { employment_type: input.employment_type } : {}),
        ...(input.pay_scheme !== undefined ? { pay_scheme: input.pay_scheme } : {}),
        ...(input.base_salary !== undefined
          ? { base_salary: toDecimalString(input.base_salary) }
          : {}),
        ...(input.start_date !== undefined
          ? { start_date: input.start_date ? new Date(`${input.start_date}T00:00:00.000Z`) : null }
          : {}),
        ...(input.end_date !== undefined
          ? { end_date: input.end_date ? new Date(`${input.end_date}T00:00:00.000Z`) : null }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      select: SAFE_USER_SELECT,
    });

    // Jika akun dinonaktifkan, tutup semua sesi aktifnya segera
    if (input.status === "Nonaktif") {
      await tx.sessionLog.updateMany({
        where: { user_id: userId, status: "Aktif" },
        data: { status: "Logout", logout_at: new Date() },
      });
    }

    if (actor) {
      await recordActivityLog(
        {
          userId: actor.user_id,
          actorName: actor.full_name,
          actorRole: actor.role_name,
          moduleCode: "USERS",
          action: input.status === "Nonaktif" ? "DEACTIVATE" : "UPDATE",
          entityRef: saved.username,
          description:
            input.status !== undefined
              ? `Mengubah status akun ${saved.full_name} menjadi ${input.status}.`
              : `Memperbarui profil & role pengguna ${saved.full_name}.`,
        },
        tx,
      );
    }

    return saved;
  });

  return serializeUser(updated);
}

export async function resetUserPasswordService(
  userId: number,
  input: ResetPasswordInput,
  actor?: UserActorMeta,
) {
  const existing = await findUserByIdSafe(userId);
  if (!existing) {
    throw new NotFoundError("Pengguna tidak ditemukan.");
  }

  const passwordHash = await hashPassword(input.new_password);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { user_id: userId },
      data: { password_hash: passwordHash },
    });
    // Paksa login ulang dengan kata sandi baru
    await tx.sessionLog.updateMany({
      where: { user_id: userId, status: "Aktif" },
      data: { status: "Logout", logout_at: new Date() },
    });

    if (actor) {
      await recordActivityLog(
        {
          userId: actor.user_id,
          actorName: actor.full_name,
          actorRole: actor.role_name,
          moduleCode: "USERS",
          action: "UPDATE",
          entityRef: existing.username,
          description: `Mereset kata sandi akun ${existing.full_name} (sesi aktif diputus).`,
        },
        tx,
      );
    }
  });

  return { user_id: userId, reset: true };
}

export async function getPermissionMatrixService() {
  const roles = await findAllRolesWithPermissions();
  return roles.map((r) => ({
    role_id: r.role_id,
    role_name: r.role_name,
    is_locked: r.role_name === "Owner",
    permissions: r.role_permissions.map((rp) => ({
      role_permission_id: rp.role_permission_id,
      module_id: rp.module_id,
      module_code: rp.module.module_code,
      module_name: rp.module.module_name,
      can_view: rp.can_view,
      can_create: rp.can_create,
      can_edit: rp.can_edit,
      can_delete: rp.can_delete,
    })),
  }));
}

export async function updateRolePermissionService(
  input: UpdateRolePermissionInput,
  actor?: UserActorMeta,
) {
  const role = await findRoleById(input.role_id);
  if (!role) {
    throw new NotFoundError("Role tidak ditemukan.");
  }
  if (role.role_name === "Owner") {
    throw new ForbiddenError("Izin untuk role Owner terkunci dan tidak dapat diubah.");
  }

  const normalized = normalizePermissionFlags({
    can_view: input.can_view,
    can_create: input.can_create,
    can_edit: input.can_edit,
    can_delete: input.can_delete,
  });

  const updated = await prisma.rolePermission.upsert({
    where: {
      role_id_module_id: {
        role_id: input.role_id,
        module_id: input.module_id,
      },
    },
    update: {
      can_view: normalized.can_view,
      can_create: normalized.can_create,
      can_edit: normalized.can_edit,
      can_delete: normalized.can_delete,
    },
    create: {
      role_id: input.role_id,
      module_id: input.module_id,
      can_view: normalized.can_view,
      can_create: normalized.can_create,
      can_edit: normalized.can_edit,
      can_delete: normalized.can_delete,
    },
    include: { module: true },
  });

  invalidateRbacCache(input.role_id);

  if (actor) {
    await recordActivityLog({
      userId: actor.user_id,
      actorName: actor.full_name,
      actorRole: actor.role_name,
      moduleCode: "USERS",
      action: "UPDATE",
      entityRef: `${role.role_name}:${updated.module.module_code}`,
      description: `Memperbarui izin role ${role.role_name} untuk modul ${updated.module.module_code}.`,
    });
  }

  return {
    role_permission_id: updated.role_permission_id,
    role_id: updated.role_id,
    module_id: updated.module_id,
    module_code: updated.module.module_code,
    can_view: updated.can_view,
    can_create: updated.can_create,
    can_edit: updated.can_edit,
    can_delete: updated.can_delete,
  };
}

export async function getUserPermissionsService(userId: number) {
  const user = await findUserByIdSafe(userId);
  if (!user) {
    throw new NotFoundError("Pengguna tidak ditemukan.");
  }

  const roleName = user.role.role_name as RoleName;
  const roleDefault = await getRolePermissions(user.role_id);
  const overrides = await prisma.userPermission.findMany({
    where: { user_id: userId },
    include: { module: { select: { module_code: true } } },
  });

  const effective = applyPermissionOverrides(
    roleDefault,
    roleName,
    overrides.map((o) => ({
      module_code: o.module.module_code as ModuleCode,
      can_view: o.can_view,
      can_create: o.can_create,
      can_edit: o.can_edit,
      can_delete: o.can_delete,
    })),
  );

  return {
    user_id: user.user_id,
    username: user.username,
    full_name: user.full_name,
    role_name: roleName,
    has_override: overrides.length > 0,
    role_default: roleDefault,
    effective,
  };
}

export async function upsertUserPermissionService(
  userId: number,
  input: UpdateUserPermissionInput,
  actor?: UserActorMeta,
) {
  const user = await findUserByIdSafe(userId);
  if (!user) {
    throw new NotFoundError("Pengguna tidak ditemukan.");
  }
  if (user.role.role_name === "Owner") {
    throw new ForbiddenError("Izin akun Owner selalu penuh dan tidak dapat di-override.");
  }

  const mod = await prisma.module.findUnique({ where: { module_code: input.module_code } });
  if (!mod) {
    throw new NotFoundError("Modul tidak ditemukan.");
  }

  const roleDefault = await getRolePermissions(user.role_id);
  const existingOverride = await prisma.userPermission.findUnique({
    where: {
      user_id_module_id: {
        user_id: userId,
        module_id: mod.module_id,
      },
    },
  });

  const resolved = resolveUserPermissionOverride(roleDefault[input.module_code], existingOverride, {
    can_view: input.can_view,
    can_create: input.can_create,
    can_edit: input.can_edit,
    can_delete: input.can_delete,
  });

  if (resolved.isEmpty) {
    if (existingOverride) {
      await prisma.userPermission.delete({
        where: {
          user_id_module_id: {
            user_id: userId,
            module_id: mod.module_id,
          },
        },
      });
    }
  } else {
    await prisma.userPermission.upsert({
      where: {
        user_id_module_id: {
          user_id: userId,
          module_id: mod.module_id,
        },
      },
      update: {
        can_view: resolved.can_view,
        can_create: resolved.can_create,
        can_edit: resolved.can_edit,
        can_delete: resolved.can_delete,
      },
      create: {
        user_id: userId,
        module_id: mod.module_id,
        can_view: resolved.can_view,
        can_create: resolved.can_create,
        can_edit: resolved.can_edit,
        can_delete: resolved.can_delete,
      },
    });
  }

  if (actor) {
    await recordActivityLog({
      userId: actor.user_id,
      actorName: actor.full_name,
      actorRole: actor.role_name,
      moduleCode: "USERS",
      action: "UPDATE",
      entityRef: `${user.username}:${input.module_code}`,
      description: `Mengatur izin khusus ${user.full_name} pada modul ${input.module_code}.`,
    });
  }

  return getUserPermissionsService(userId);
}

export async function resetUserPermissionsService(userId: number, actor?: UserActorMeta) {
  const user = await findUserByIdSafe(userId);
  if (!user) {
    throw new NotFoundError("Pengguna tidak ditemukan.");
  }

  await prisma.userPermission.deleteMany({ where: { user_id: userId } });

  if (actor) {
    await recordActivityLog({
      userId: actor.user_id,
      actorName: actor.full_name,
      actorRole: actor.role_name,
      moduleCode: "USERS",
      action: "UPDATE",
      entityRef: user.username,
      description: `Mereset izin khusus ${user.full_name} kembali ke default role ${user.role.role_name}.`,
    });
  }

  return getUserPermissionsService(userId);
}

export async function listAuditLogsService(query: ListAuditLogsQuery) {
  const where: Prisma.ActivityLogWhereInput = {
    ...(query.module_code && query.module_code !== "ALL"
      ? { module_code: query.module_code }
      : {}),
    ...(query.action && query.action !== "ALL" ? { action: query.action } : {}),
    ...(query.search
      ? {
          OR: [
            { actor_name: { contains: query.search, mode: "insensitive" } },
            { entity_ref: { contains: query.search, mode: "insensitive" } },
            { description: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [activityRows, activityTotal, sessionRows] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip,
      take: query.limit,
    }),
    prisma.activityLog.count({ where }),
    prisma.sessionLog.findMany({
      orderBy: { login_at: "desc" },
      take: 50,
      include: {
        user: {
          select: {
            username: true,
            full_name: true,
            role: { select: { role_name: true } },
          },
        },
      },
    }),
  ]);

  return {
    activity_logs: activityRows.map((l) => ({
      log_id: l.log_id,
      timestamp: l.created_at.toISOString(),
      actor_name: l.actor_name,
      actor_role: l.actor_role,
      module_code: l.module_code,
      action: l.action,
      entity_ref: l.entity_ref,
      description: l.description,
    })),
    activity_meta: {
      page: query.page,
      limit: query.limit,
      total: activityTotal,
      total_pages: Math.max(1, Math.ceil(activityTotal / query.limit)),
    },
    session_logs: sessionRows.map((s) => ({
      session_id: s.session_id,
      username: s.user.username,
      full_name: s.user.full_name,
      role_name: s.user.role.role_name,
      login_at: s.login_at.toISOString(),
      logout_at: s.logout_at ? s.logout_at.toISOString() : null,
      status: s.status,
    })),
  };
}
