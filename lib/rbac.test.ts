import { beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError, TooManyRequestsError, UnauthorizedError } from "./errors";
import { enforceLoginRateLimit, resetLoginRateLimit } from "./rate-limit";
import {
  applyPermissionOverrides,
  assertAccess,
  normalizePermissionFlags,
  resolveUserPermissionOverride,
} from "./rbac";
import { ROLE_PERMISSION_DEFAULTS, RoleName } from "./types/domain";

function makeUser(role: RoleName, status: "Aktif" | "Nonaktif" = "Aktif") {
  return {
    role_name: role,
    status,
    permissions: ROLE_PERMISSION_DEFAULTS[role],
  };
}

describe("Matriks RBAC 4 Role (lib/rbac.ts)", () => {
  it("Owner dapat mengakses seluruh modul (V C E D) dan fitur Owner-only", () => {
    const owner = makeUser("Owner");
    expect(() => assertAccess(owner, { roles: ["Owner"] })).not.toThrow();
    expect(() => assertAccess(owner, { permission: ["SALES", "delete"] })).not.toThrow();
    expect(() => assertAccess(owner, { permission: ["SCM", "delete"] })).not.toThrow();
    expect(() => assertAccess(owner, { permission: ["FINANCE", "edit"] })).not.toThrow();
    expect(() => assertAccess(owner, { permission: ["HR", "delete"] })).not.toThrow();
  });

  it("Manager/SDM ditolak (403) pada fitur Admin Owner-only, tetapi memiliki V/C/E penuh di SALES, SCM, FINANCE, dan HR", () => {
    const manager = makeUser("Manager/SDM");
    // Hard guard Admin Owner-only (user management & RBAC settings)
    expect(() => assertAccess(manager, { roles: ["Owner"] })).toThrow(ForbiddenError);
    // Operasional & HR penuh (tanpa delete)
    expect(() => assertAccess(manager, { permission: ["SALES", "create"] })).not.toThrow();
    expect(() => assertAccess(manager, { permission: ["FINANCE", "edit"] })).not.toThrow();
    expect(() => assertAccess(manager, { permission: ["HR", "view"] })).not.toThrow();
    expect(() => assertAccess(manager, { permission: ["HR", "create"] })).not.toThrow();
    expect(() => assertAccess(manager, { permission: ["HR", "edit"] })).not.toThrow();
    // Tidak boleh delete di modul mana pun
    expect(() => assertAccess(manager, { permission: ["HR", "delete"] })).toThrow(ForbiddenError);
    expect(() => assertAccess(manager, { permission: ["SALES", "delete"] })).toThrow(ForbiddenError);
  });

  it("Pegawai ditolak (403) pada seluruh modul HR, tetapi boleh V/C/E pada SALES, SCM, FINANCE", () => {
    const pegawai = makeUser("Pegawai");
    expect(() => assertAccess(pegawai, { permission: ["HR", "view"] })).toThrow(ForbiddenError);
    expect(() => assertAccess(pegawai, { permission: ["HR", "edit"] })).toThrow(ForbiddenError);
    expect(() => assertAccess(pegawai, { roles: ["Owner"] })).toThrow(ForbiddenError);

    expect(() => assertAccess(pegawai, { permission: ["SALES", "create"] })).not.toThrow();
    expect(() => assertAccess(pegawai, { permission: ["SCM", "edit"] })).not.toThrow();
    expect(() => assertAccess(pegawai, { permission: ["FINANCE", "edit"] })).not.toThrow();
    expect(() => assertAccess(pegawai, { permission: ["FINANCE", "delete"] })).toThrow(
      ForbiddenError,
    );
  });

  it("Anak PKL fokus pada SALES & SCM, boleh lihat Finance (view-only), dan 403 pada mutasi Finance serta seluruh HR", () => {
    const pkl = makeUser("Anak PKL");
    expect(() => assertAccess(pkl, { permission: ["SALES", "create"] })).not.toThrow();
    expect(() => assertAccess(pkl, { permission: ["SCM", "edit"] })).not.toThrow();
    expect(() => assertAccess(pkl, { permission: ["FINANCE", "view"] })).not.toThrow();

    // Anak PKL dilarang verifikasi/buat/hapus di Finance maupun akses HR (kecuali via user_permissions)
    expect(() => assertAccess(pkl, { permission: ["FINANCE", "create"] })).toThrow(ForbiddenError);
    expect(() => assertAccess(pkl, { permission: ["FINANCE", "edit"] })).toThrow(ForbiddenError);
    expect(() => assertAccess(pkl, { permission: ["FINANCE", "delete"] })).toThrow(ForbiddenError);
    expect(() => assertAccess(pkl, { permission: ["HR", "view"] })).toThrow(ForbiddenError);
  });

  it("Akun berstatus Nonaktif langsung ditolak (401) pada setiap request", () => {
    const inactiveOwner = makeUser("Owner", "Nonaktif");
    const inactivePegawai = makeUser("Pegawai", "Nonaktif");

    expect(() => assertAccess(inactiveOwner, { permission: ["SALES", "view"] })).toThrow(
      UnauthorizedError,
    );
    expect(() => assertAccess(inactivePegawai, {})).toThrow(UnauthorizedError);
  });

  it("menggabungkan override user_permissions untuk non-Owner, menegakkan aturan berjenjang View, dan tetap mengunci Owner", () => {
    const pklBase = ROLE_PERMISSION_DEFAULTS["Anak PKL"];
    // Ketika View = false, Create/Edit/Delete otomatis ikut dipaksa false
    const mergedPklViewOff = applyPermissionOverrides(pklBase, "Anak PKL", [
      {
        module_code: "FINANCE",
        can_view: false,
        can_create: null,
        can_edit: true,
        can_delete: true,
      },
    ]);
    expect(mergedPklViewOff.FINANCE).toEqual({
      view: false,
      create: false,
      edit: false,
      delete: false,
    });
    expect(mergedPklViewOff.SALES.create).toBe(true);

    // Ketika View = true, override Edit diperbolehkan
    const mergedPklViewOn = applyPermissionOverrides(pklBase, "Anak PKL", [
      {
        module_code: "FINANCE",
        can_view: true,
        can_create: null,
        can_edit: true,
        can_delete: null,
      },
    ]);
    expect(mergedPklViewOn.FINANCE.view).toBe(true);
    expect(mergedPklViewOn.FINANCE.edit).toBe(true);
    expect(mergedPklViewOn.FINANCE.create).toBe(false);

    const ownerBase = ROLE_PERMISSION_DEFAULTS.Owner;
    const mergedOwner = applyPermissionOverrides(ownerBase, "Owner", [
      {
        module_code: "FINANCE",
        can_view: false,
        can_create: false,
        can_edit: false,
        can_delete: false,
      },
    ]);
    expect(mergedOwner.FINANCE.view).toBe(true);
    expect(mergedOwner.FINANCE.delete).toBe(true);
  });

  it("menegakkan aturan berjenjang View -> C/E/D pada normalizePermissionFlags dan resolveUserPermissionOverride", () => {
    // 1. Role permission flags: View = false memaksa C/E/D = false
    expect(
      normalizePermissionFlags({
        can_view: false,
        can_create: true,
        can_edit: true,
        can_delete: true,
      }),
    ).toEqual({
      can_view: false,
      can_create: false,
      can_edit: false,
      can_delete: false,
    });

    expect(
      normalizePermissionFlags({
        can_view: true,
        can_create: true,
        can_edit: false,
        can_delete: false,
      }),
    ).toEqual({
      can_view: true,
      can_create: true,
      can_edit: false,
      can_delete: false,
    });

    // 2. Pegawai (default FINANCE: V=true, C=true, E=true, D=false) dimatikan View-nya
    const pegawaiFinanceDefault = ROLE_PERMISSION_DEFAULTS.Pegawai.FINANCE;
    const turnedOff = resolveUserPermissionOverride(pegawaiFinanceDefault, null, {
      can_view: false,
    });
    expect(turnedOff).toEqual({
      can_view: false,
      can_create: false,
      can_edit: false,
      can_delete: null, // sama dengan default false
      isEmpty: false,
    });

    // 3. Anak PKL (default HR: V=false, C=false, E=false, D=false) tidak bisa diberi Edit jika View masih false
    const pklHrDefault = ROLE_PERMISSION_DEFAULTS["Anak PKL"].HR;
    const illegalEditWithoutView = resolveUserPermissionOverride(pklHrDefault, null, {
      can_edit: true,
    });
    expect(illegalEditWithoutView.isEmpty).toBe(true);

    // 4. Anak PKL diberi View=true lalu Edit=true pada HR, kemudian View dimatikan -> kembali bersih (isEmpty)
    const grantedHr = resolveUserPermissionOverride(pklHrDefault, null, {
      can_view: true,
      can_edit: true,
    });
    expect(grantedHr).toEqual({
      can_view: true,
      can_create: null,
      can_edit: true,
      can_delete: null,
      isEmpty: false,
    });
    const revokedHr = resolveUserPermissionOverride(pklHrDefault, grantedHr, {
      can_view: false,
    });
    expect(revokedHr.isEmpty).toBe(true);
  });
});

describe("Rate-Limit Login In-Memory (lib/rate-limit.ts)", () => {
  beforeEach(() => {
    resetLoginRateLimit();
  });

  it("mengizinkan 5 percobaan dalam 1 menit dan menolak percobaan ke-6 dengan 429", () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 5; i++) {
      expect(() => enforceLoginRateLimit("10.0.0.1", now + i * 1000)).not.toThrow();
    }
    expect(() => enforceLoginRateLimit("10.0.0.1", now + 6000)).toThrow(TooManyRequestsError);
    // IP berbeda tidak terpengaruh
    expect(() => enforceLoginRateLimit("10.0.0.2", now + 6000)).not.toThrow();
    // Setelah 60 detik jendela di-reset
    expect(() => enforceLoginRateLimit("10.0.0.1", now + 61_000)).not.toThrow();
  });
});
