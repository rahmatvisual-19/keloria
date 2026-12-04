import crypto from "node:crypto";
import { recordActivityLog } from "@/lib/activity-log";
import { signSessionToken, verifyPassword } from "@/lib/auth";
import { UnauthorizedError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { getEffectiveUserPermissions } from "@/lib/rbac";
import { RoleName } from "@/lib/types/domain";
import { AuthenticatedUser } from "@/lib/withAuth";
import { LoginInput } from "./schema";

const GENERIC_AUTH_ERROR = "Username atau kata sandi salah.";

/**
 * Autentikasi user: verifikasi password bcrypt, cek status Aktif,
 * catat sesi di `session_logs`, perbarui `last_login`, dan terbitkan JWT berisi `sid`.
 */
export async function loginService(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { username: input.username },
    include: { role: true },
  });

  if (!user) {
    throw new UnauthorizedError(GENERIC_AUTH_ERROR);
  }

  const valid = await verifyPassword(input.password, user.password_hash);
  if (!valid) {
    throw new UnauthorizedError(GENERIC_AUTH_ERROR);
  }

  if (user.status !== "Aktif") {
    throw new UnauthorizedError("Akun Anda berstatus Nonaktif. Hubungi Owner.");
  }

  const sessionId = crypto.randomUUID();
  const now = new Date();

  const roleName = user.role.role_name as RoleName;

  await prisma.$transaction(async (tx) => {
    await tx.sessionLog.create({
      data: {
        session_id: sessionId,
        user_id: user.user_id,
        login_at: now,
        status: "Aktif",
      },
    });
    await tx.user.update({
      where: { user_id: user.user_id },
      data: { last_login: now },
    });
    await recordActivityLog(
      {
        userId: user.user_id,
        actorName: user.full_name,
        actorRole: roleName,
        moduleCode: "AUTH",
        action: "LOGIN",
        entityRef: user.username,
        description: "Login berhasil melalui halaman autentikasi.",
      },
      tx,
    );
  });

  const permissions = await getEffectiveUserPermissions(user.user_id, user.role_id, roleName);

  const token = await signSessionToken({
    sub: String(user.user_id),
    sid: sessionId,
    role: roleName,
  });

  return {
    token,
    user: {
      user_id: user.user_id,
      role_id: user.role_id,
      role_name: roleName,
      full_name: user.full_name,
      username: user.username,
      phone: user.phone,
      employment_type: user.employment_type,
      pay_scheme: user.pay_scheme,
      status: user.status,
      last_login: now.toISOString(),
      permissions,
    },
  };
}

/**
 * Menutup sesi aktif pada tabel `session_logs` saat logout.
 */
export async function logoutService(sessionId: string | null) {
  if (!sessionId) return;
  const session = await prisma.sessionLog.findUnique({
    where: { session_id: sessionId },
    include: {
      user: {
        select: {
          user_id: true,
          full_name: true,
          username: true,
          role: { select: { role_name: true } },
        },
      },
    },
  });

  if (!session || session.status !== "Aktif") return;

  await prisma.$transaction(async (tx) => {
    await tx.sessionLog.updateMany({
      where: { session_id: sessionId, status: "Aktif" },
      data: { status: "Logout", logout_at: new Date() },
    });
    await recordActivityLog(
      {
        userId: session.user.user_id,
        actorName: session.user.full_name,
        actorRole: session.user.role.role_name,
        moduleCode: "AUTH",
        action: "LOGOUT",
        entityRef: session.user.username,
        description: "Keluar dari sesi Kelo-ERP.",
      },
      tx,
    );
  });
}

/**
 * Mengembalikan profil user yang sedang login (tanpa password_hash) + matriks izin.
 */
export function getMeService(user: AuthenticatedUser) {
  return {
    user_id: user.user_id,
    role_id: user.role_id,
    role_name: user.role_name,
    full_name: user.full_name,
    username: user.username,
    phone: user.phone,
    employment_type: user.employment_type,
    pay_scheme: user.pay_scheme,
    status: user.status,
    is_owner: user.role_name === "Owner",
    permissions: user.permissions,
  };
}
