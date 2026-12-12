"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Activity,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { AppLayout } from "@/components/layouts/AppLayout";
import { useAuthSession } from "@/components/providers/AuthSessionProvider";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { EmployeeFormModal, EmployeeFormValues } from "@/components/ui/EmployeeFormModal";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import {
  ApiAuditLogsPayload,
  ApiUserRow,
  useAuditLogsQuery,
  useCreateUserMutation,
  useResetUserPasswordMutation,
  useResetUserPermissionsMutation,
  useRolePermissionsQuery,
  useUpdateRolePermissionMutation,
  useUpdateUserMutation,
  useUpdateUserPermissionMutation,
  useUserPermissionsQuery,
  useUsersQuery,
} from "@/lib/api/users";
import { formatDate, formatDateTime } from "@/lib/client/format";
import { toDecimalString } from "@/lib/money";
import { ModuleCode, PermissionAction, RoleName } from "@/lib/types/domain";

const MODULES: ModuleCode[] = ["SALES", "SCM", "FINANCE", "HR"];
const ACTIONS: { key: PermissionAction; short: string }[] = [
  { key: "view", short: "V" },
  { key: "create", short: "C" },
  { key: "edit", short: "E" },
  { key: "delete", short: "D" },
];

const ACTION_BADGE_STYLE: Record<string, string> = {
  LOGIN: "bg-sky-50 text-sky-800 border-sky-200",
  LOGOUT: "bg-slate-100 text-slate-600 border-slate-200",
  CREATE: "bg-emerald-50 text-emerald-800 border-emerald-200",
  UPDATE: "bg-indigo-50 text-indigo-800 border-indigo-200",
  VERIFY: "bg-teal-50 text-teal-800 border-teal-200",
  STATUS_CHANGE: "bg-amber-50 text-amber-800 border-amber-200",
  CANCEL: "bg-red-50 text-red-700 border-red-200",
  DEACTIVATE: "bg-red-50 text-red-700 border-red-200",
};

type ActivityRow = ApiAuditLogsPayload["activity_logs"][number];
type SessionRow = ApiAuditLogsPayload["session_logs"][number];

export default function UsersPage() {
  const { isOwner } = useAuthSession();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<"users" | "rbac" | "logs">("users");
  const [toggleTarget, setToggleTarget] = useState<ApiUserRow | null>(null);
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingUser, setEditingUser] = useState<ApiUserRow | null>(null);

  const [selectedOverrideUserId, setSelectedOverrideUserId] = useState<number>(0);
  const [overrideSearch, setOverrideSearch] = useState<string>("");
  const [pendingRoleCell, setPendingRoleCell] = useState<string | null>(null);
  const [pendingUserModule, setPendingUserModule] = useState<ModuleCode | null>(null);
  const overridePanelRef = useRef<HTMLDivElement | null>(null);

  // Modal Reset Password
  const [resetTarget, setResetTarget] = useState<ApiUserRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPass, setShowNewPass] = useState(false);

  // Filter Log Aktivitas
  const [logModuleFilter, setLogModuleFilter] = useState<string>("ALL");
  const [logActionFilter, setLogActionFilter] = useState<string>("ALL");

  const usersQuery = useUsersQuery(isOwner);
  const roleMatrixQuery = useRolePermissionsQuery(isOwner);
  const auditLogsQuery = useAuditLogsQuery(
    { module_code: logModuleFilter, action: logActionFilter },
    isOwner && activeTab === "logs",
  );

  const createUserMut = useCreateUserMutation();
  const updateUserMut = useUpdateUserMutation();
  const resetPasswordMut = useResetUserPasswordMutation();
  const updateRolePermMut = useUpdateRolePermissionMutation();
  const updateUserPermMut = useUpdateUserPermissionMutation();
  const resetUserPermMut = useResetUserPermissionsMutation();

  const users = useMemo(() => usersQuery.data?.items ?? [], [usersQuery.data]);
  const roleMatrix = useMemo(() => roleMatrixQuery.data ?? [], [roleMatrixQuery.data]);

  const roleIdByName = useMemo(() => {
    const map = new Map<RoleName, number>();
    for (const r of roleMatrix) {
      map.set(r.role_name, r.role_id);
    }
    return map;
  }, [roleMatrix]);

  const nonOwnerUsers = useMemo(() => users.filter((u) => u.role_name !== "Owner"), [users]);
  const filteredNonOwnerUsers = useMemo(() => {
    const q = overrideSearch.trim().toLowerCase();
    if (!q) return nonOwnerUsers;
    return nonOwnerUsers.filter((u) => {
      const overrideKeyword = u.has_permission_override ? "override" : "";
      return `${u.full_name} ${u.username} ${u.role_name} ${overrideKeyword}`
        .toLowerCase()
        .includes(q);
    });
  }, [nonOwnerUsers, overrideSearch]);

  const selectedOverrideUser = useMemo(
    () =>
      nonOwnerUsers.find((u) => u.user_id === selectedOverrideUserId) ??
      nonOwnerUsers.find((u) => u.role_name === "Anak PKL") ??
      nonOwnerUsers[0] ??
      null,
    [nonOwnerUsers, selectedOverrideUserId],
  );

  const userPermQuery = useUserPermissionsQuery(
    selectedOverrideUser?.user_id ?? 0,
    isOwner && activeTab === "rbac" && Boolean(selectedOverrideUser),
  );

  if (!isOwner) {
    return (
      <AppLayout>
        <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-slate-200 bg-white px-8 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Akses Khusus Owner (403)</h1>
          <p className="mt-2 text-sm text-slate-600">
            Manajemen pengguna, pengaturan matriks hak akses, dan log aktivitas hanya dapat dibuka
            oleh Owner.
          </p>
        </div>
      </AppLayout>
    );
  }

  const handleSaveUser = async (values: EmployeeFormValues) => {
    const roleId = roleIdByName.get(values.role_name);
    if (!roleId) {
      showToast("Data role belum termuat, coba beberapa saat lagi.", "error");
      return;
    }

    try {
      if (modalMode === "create") {
        await createUserMut.mutateAsync({
          role_id: roleId,
          full_name: values.full_name,
          phone: values.phone || null,
          employment_type: values.employment_type,
          pay_scheme: values.pay_scheme,
          base_salary: toDecimalString(values.base_salary),
          start_date: values.start_date || null,
          end_date: values.end_date || null,
          username: values.username,
          password: values.password,
          status: "Aktif",
        });
        showToast(
          `Pengguna ${values.full_name} berhasil ditambahkan`,
          "success",
          `Role: ${values.role_name}`,
        );
      } else if (modalMode === "edit" && editingUser) {
        await updateUserMut.mutateAsync({
          userId: editingUser.user_id,
          payload: {
            role_id: roleId,
            full_name: values.full_name,
            phone: values.phone || null,
            employment_type: values.employment_type,
            pay_scheme: values.pay_scheme,
            base_salary: toDecimalString(values.base_salary),
            start_date: values.start_date || null,
            end_date: values.end_date || null,
          },
        });
        showToast(`Data ${values.full_name} berhasil diperbarui`);
      }
      setModalMode(null);
      setEditingUser(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menyimpan data pengguna.", "error");
    }
  };

  const confirmToggleStatus = async () => {
    if (!toggleTarget) return;
    const nextStatus = toggleTarget.status === "Aktif" ? "Nonaktif" : "Aktif";
    try {
      await updateUserMut.mutateAsync({
        userId: toggleTarget.user_id,
        payload: { status: nextStatus },
      });
      showToast(
        `Status ${toggleTarget.full_name} diubah menjadi ${nextStatus}`,
        nextStatus === "Nonaktif" ? "info" : "success",
      );
      setToggleTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mengubah status akun.", "error");
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 8) return;
    try {
      await resetPasswordMut.mutateAsync({
        userId: resetTarget.user_id,
        newPassword,
      });
      showToast(
        `Kata sandi ${resetTarget.full_name} direset`,
        "success",
        "Pengguna wajib login ulang dengan kata sandi baru.",
      );
      setResetTarget(null);
      setNewPassword("");
      setShowNewPass(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mereset kata sandi.", "error");
    }
  };

  const userColumns: ColumnDef<ApiUserRow>[] = [
    {
      key: "name",
      header: "Nama & Username",
      render: (u) => (
        <div>
          <p className="font-semibold text-slate-900">{u.full_name}</p>
          <p className="text-xs text-slate-500">@{u.username}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (u) => <StatusBadge status={u.role_name} />,
    },
    {
      key: "emp",
      header: "Status Kerja",
      render: (u) => (
        <div>
          <span className="text-xs text-slate-700">
            {u.employment_type} • {u.pay_scheme}
          </span>
          {(u.start_date || u.end_date) && (
            <p className="text-[11px] text-slate-400">
              {u.start_date ? formatDate(u.start_date) : "-"} s.d.{" "}
              {u.end_date ? formatDate(u.end_date) : "Sekarang"}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "last_login",
      header: "Login Terakhir",
      render: (u) => <span className="text-xs text-slate-600">{formatDateTime(u.last_login)}</span>,
    },
    {
      key: "status",
      header: "Status Akun",
      render: (u) => <StatusBadge status={u.status} />,
    },
    {
      key: "action",
      header: "Aksi",
      align: "center",
      render: (u) =>
        u.role_name === "Owner" ? (
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <Lock className="h-3 w-3" /> Terkunci
          </span>
        ) : (
          <ActionMenu
            ariaLabel={`Aksi untuk ${u.full_name}`}
            items={[
              {
                label: "Edit Data Pengguna",
                icon: <Pencil className="h-3.5 w-3.5" />,
                onClick: () => {
                  setEditingUser(u);
                  setModalMode("edit");
                },
              },
              {
                label: "Atur Izin Khusus",
                icon: <UserCog className="h-3.5 w-3.5" />,
                onClick: () => {
                  setSelectedOverrideUserId(u.user_id);
                  setOverrideSearch("");
                  setActiveTab("rbac");
                  window.setTimeout(() => {
                    overridePanelRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }, 60);
                },
              },
              {
                label: "Reset Kata Sandi",
                icon: <KeyRound className="h-3.5 w-3.5" />,
                onClick: () => {
                  setResetTarget(u);
                  setNewPassword("");
                  setShowNewPass(false);
                },
              },
              {
                label: u.status === "Aktif" ? "Nonaktifkan Akun" : "Aktifkan Akun",
                variant: u.status === "Aktif" ? "danger" : "primary",
                onClick: () => setToggleTarget(u),
              },
            ]}
          />
        ),
    },
  ];

  const activityColumns: ColumnDef<ActivityRow>[] = [
    {
      key: "time",
      header: "Waktu (WIB)",
      render: (l) => <span className="text-xs whitespace-nowrap">{formatDateTime(l.timestamp)}</span>,
    },
    {
      key: "actor",
      header: "Pengguna",
      render: (l) => (
        <div>
          <p className="text-xs font-semibold text-slate-900">{l.actor_name}</p>
          <p className="text-[11px] text-slate-500">{l.actor_role}</p>
        </div>
      ),
    },
    {
      key: "mod",
      header: "Modul & Aksi",
      render: (l) => (
        <div className="flex items-center gap-1.5">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
            {l.module_code}
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              ACTION_BADGE_STYLE[l.action] ?? "border-slate-200 bg-slate-100 text-slate-700"
            }`}
          >
            {l.action}
          </span>
        </div>
      ),
    },
    {
      key: "ref",
      header: "Referensi",
      render: (l) => <span className="font-mono text-xs text-slate-800">{l.entity_ref}</span>,
    },
    {
      key: "desc",
      header: "Keterangan",
      render: (l) => <span className="text-xs text-slate-700">{l.description}</span>,
    },
  ];

  const sessionColumns: ColumnDef<SessionRow>[] = [
    {
      key: "sid",
      header: "ID Sesi",
      render: (s) => (
        <span className="font-mono text-xs text-slate-700">{s.session_id.slice(0, 12)}...</span>
      ),
    },
    {
      key: "user",
      header: "Pengguna",
      render: (s) => (
        <div>
          <p className="text-xs font-semibold text-slate-900">{s.full_name}</p>
          <p className="text-[11px] text-slate-500">@{s.username}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (s) => <StatusBadge status={s.role_name} />,
    },
    {
      key: "login",
      header: "Waktu Login",
      render: (s) => <span className="text-xs">{formatDateTime(s.login_at)}</span>,
    },
    {
      key: "logout",
      header: "Waktu Logout",
      render: (s) => (
        <span className="text-xs text-slate-600">{s.logout_at ? formatDateTime(s.logout_at) : "-"}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (s) => (
        <StatusBadge status={s.status === "Aktif" ? "Aktif" : "Nonaktif"} label={s.status} />
      ),
    },
  ];

  const activityLogs = auditLogsQuery.data?.activity_logs ?? [];
  const sessionLogs = auditLogsQuery.data?.session_logs ?? [];

  return (
    <AppLayout>
      <PageHeader
        title="Pengaturan Sistem & Akses (RBAC)"
        description="Khusus Owner — kelola akun pengguna, reset kata sandi, hak akses per role (role_permissions) & per individu (user_permissions), serta log aktivitas."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingUser(null);
              setModalMode("create");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" />
            Tambah Pengguna
          </button>
        }
      />

      <Tabs
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: "users", label: "Manajemen Akun", badgeCount: users.length },
          { id: "rbac", label: "Hak Akses Role & User" },
          {
            id: "logs",
            label: "Log Aktivitas & Sesi",
            icon: <Activity className="h-4 w-4" />,
          },
        ]}
      />

      {activeTab === "users" && (
        <DataTable
          data={users}
          columns={userColumns}
          rowKey={(u) => u.user_id}
          searchPlaceholder="Cari nama atau username..."
          searchKeys={(u) => `${u.full_name} ${u.username} ${u.role_name}`}
          loading={usersQuery.isLoading}
          error={usersQuery.isError ? "Gagal memuat daftar pengguna dari server." : null}
          onRetry={() => void usersQuery.refetch()}
          retrying={usersQuery.isFetching}
          emptyTitle="Belum ada pengguna"
        />
      )}

      {activeTab === "rbac" && (
        <div className="space-y-6">
          {/* 1. Matriks role_permissions */}
          {roleMatrixQuery.isLoading ? (
            <TableSkeleton rows={4} columns={5} />
          ) : roleMatrixQuery.isError ? (
            <QueryErrorState
              title="Gagal memuat matriks hak akses"
              message="Tidak dapat mengambil daftar role dan izin modul dari server."
              onRetry={() => void roleMatrixQuery.refetch()}
              retrying={roleMatrixQuery.isFetching}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                Matriks Hak Akses per Jabatan (<code>role_permissions</code> — V = View, C = Create,
                E = Edit, D = Delete)
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Baris Owner selalu terkunci penuh. Menonaktifkan izin <strong>View (V)</strong> akan
                otomatis menonaktifkan <strong>Create (C)</strong>, <strong>Edit (E)</strong>, dan{" "}
                <strong>Delete (D)</strong>.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3">Role</th>
                    {MODULES.map((mod) => (
                      <th key={mod} className="px-4 py-3 text-center">
                        {mod}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {roleMatrix.map((roleItem) => {
                    const locked = roleItem.is_locked;
                    return (
                      <tr key={roleItem.role_id} className={locked ? "bg-emerald-50/30" : ""}>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <StatusBadge status={roleItem.role_name} />
                            {locked && <Lock className="h-3.5 w-3.5 text-slate-400" />}
                          </div>
                        </td>
                        {MODULES.map((mod) => {
                          const perm = roleItem.permissions.find((p) => p.module_code === mod);
                          if (!perm) return <td key={mod} className="px-4 py-3.5 text-center">-</td>;
                          const permFlags: Record<PermissionAction, boolean> = {
                            view: perm.can_view,
                            create: perm.can_create,
                            edit: perm.can_edit,
                            delete: perm.can_delete,
                          };
                          const cellKey = `${roleItem.role_id}:${mod}`;
                          const isCellLoading = pendingRoleCell === cellKey;
                          const isAnyRolePending =
                            pendingRoleCell !== null || updateRolePermMut.isPending;

                          return (
                            <td key={mod} className="px-4 py-3.5">
                              <div className="flex flex-col items-center gap-1">
                                <div className="flex items-center justify-center gap-2">
                                  {ACTIONS.map((act) => {
                                    const checked = permFlags[act.key];
                                    const disabledByView = act.key !== "view" && !permFlags.view;
                                    const isDisabled =
                                      locked || isAnyRolePending || disabledByView;
                                    return (
                                      <label
                                        key={act.key}
                                        title={
                                          disabledByView
                                            ? "Aktifkan izin View (V) terlebih dahulu"
                                            : undefined
                                        }
                                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-opacity ${
                                          checked
                                            ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                            : "border-slate-200 bg-white text-slate-400"
                                        } ${
                                          isDisabled
                                            ? "cursor-not-allowed opacity-55"
                                            : "cursor-pointer hover:border-emerald-400"
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          disabled={isDisabled}
                                          onChange={async (e) => {
                                            const nextChecked = e.target.checked;
                                            const nextFlags =
                                              act.key === "view" && !nextChecked
                                                ? {
                                                    view: false,
                                                    create: false,
                                                    edit: false,
                                                    delete: false,
                                                  }
                                                : { ...permFlags, [act.key]: nextChecked };
                                            setPendingRoleCell(cellKey);
                                            try {
                                              await updateRolePermMut.mutateAsync({
                                                role_id: roleItem.role_id,
                                                module_id: perm.module_id,
                                                can_view: nextFlags.view,
                                                can_create: nextFlags.create,
                                                can_edit: nextFlags.edit,
                                                can_delete: nextFlags.delete,
                                              });
                                              showToast(
                                                act.key === "view" && !nextChecked
                                                  ? `Izin ${roleItem.role_name} → ${mod} dinonaktifkan (V/C/E/D)`
                                                  : `Izin ${roleItem.role_name} → ${mod}.${act.key} diperbarui`,
                                                "info",
                                              );
                                            } catch (err) {
                                              showToast(
                                                err instanceof Error
                                                  ? err.message
                                                  : "Gagal memperbarui izin role.",
                                                "error",
                                              );
                                            } finally {
                                              setPendingRoleCell(null);
                                            }
                                          }}
                                          className="h-3.5 w-3.5 accent-emerald-800"
                                        />
                                        {act.short}
                                      </label>
                                    );
                                  })}
                                </div>
                                {isCellLoading && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Menyimpan...
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* 2. Panel user_permissions (Izin Khusus Per Individu) */}
          {nonOwnerUsers.length > 0 && selectedOverrideUser && (
            <div
              ref={overridePanelRef}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
            >
              <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-4">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <UserCog className="h-4 w-4 text-emerald-700" />
                  Izin Khusus Per Individu (<code>user_permissions</code>)
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Pilih akun pengguna di sisi kiri untuk memberi pengecualian akses tanpa mengubah
                  aturan default role. Menonaktifkan <strong>View (V)</strong> akan otomatis
                  menonaktifkan <strong>C/E/D</strong>.
                </p>
              </div>

              <div className="grid divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                {/* Daftar Pengguna Interaktif yang Dapat Dicari */}
                <div className="flex flex-col bg-slate-50/40 p-4 lg:col-span-4">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      aria-label="Cari pengguna untuk izin khusus"
                      value={overrideSearch}
                      onChange={(e) => setOverrideSearch(e.target.value)}
                      placeholder="Cari nama, username, atau role..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
                    {filteredNonOwnerUsers.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-5 text-center text-xs text-slate-500">
                        Pengguna tidak ditemukan.
                      </p>
                    ) : (
                      filteredNonOwnerUsers.map((u) => {
                        const isSelected = u.user_id === selectedOverrideUser.user_id;
                        return (
                          <button
                            key={u.user_id}
                            type="button"
                            onClick={() => setSelectedOverrideUserId(u.user_id)}
                            className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                              isSelected
                                ? "border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600/20"
                                : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-900">
                                  {u.full_name}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">@{u.username}</p>
                              </div>
                              <StatusBadge status={u.role_name} />
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {u.has_permission_override && (
                                <span className="inline-flex rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                  Override Aktif
                                </span>
                              )}
                              {u.status === "Nonaktif" && (
                                <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                  Nonaktif
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Panel Matriks Izin User Terpilih */}
                <div className="flex flex-col lg:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {selectedOverrideUser.full_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          @{selectedOverrideUser.username} • Role:{" "}
                          <strong>{selectedOverrideUser.role_name}</strong>
                        </p>
                      </div>
                      {userPermQuery.isFetching && !userPermQuery.isLoading && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Memuat...
                        </span>
                      )}
                    </div>

                    {userPermQuery.data?.has_override && (
                      <button
                        type="button"
                        disabled={resetUserPermMut.isPending || pendingUserModule !== null}
                        onClick={async () => {
                          try {
                            await resetUserPermMut.mutateAsync(selectedOverrideUser.user_id);
                            showToast(
                              `Izin khusus ${selectedOverrideUser.full_name} direset ke default role`,
                              "info",
                            );
                          } catch (err) {
                            showToast(
                              err instanceof Error ? err.message : "Gagal mereset izin khusus.",
                              "error",
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                      >
                        {resetUserPermMut.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        Reset ke Default Role
                      </button>
                    )}
                  </div>

                  {userPermQuery.isLoading ? (
                    <div className="p-4">
                      <TableSkeleton rows={4} columns={3} />
                    </div>
                  ) : userPermQuery.isError ? (
                    <div className="p-4">
                      <QueryErrorState
                        title="Gagal memuat izin pengguna"
                        message="Tidak dapat mengambil rincian izin khusus untuk pengguna ini."
                        onRetry={() => void userPermQuery.refetch()}
                        retrying={userPermQuery.isFetching}
                      />
                    </div>
                  ) : (
                    userPermQuery.data && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                              <th className="px-5 py-3">Modul</th>
                              <th className="px-4 py-3">
                                Default Role ({selectedOverrideUser.role_name})
                              </th>
                              <th className="px-4 py-3 text-center">Izin Efektif Akun Ini</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {MODULES.map((mod) => {
                              const roleDefault = userPermQuery.data.role_default[mod];
                              const effective = userPermQuery.data.effective[mod];
                              const isRowLoading = pendingUserModule === mod;
                              const isAnyUserPermPending =
                                pendingUserModule !== null ||
                                updateUserPermMut.isPending ||
                                resetUserPermMut.isPending;

                              return (
                                <tr key={mod}>
                                  <td className="px-5 py-3.5">
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold text-slate-900">{mod}</span>
                                      {isRowLoading && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                          Menyimpan...
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3.5 text-xs text-slate-500">
                                    {ACTIONS.filter((a) => roleDefault[a.key])
                                      .map((a) => a.short)
                                      .join(" · ") || "Tidak ada akses"}
                                  </td>
                                  <td className="px-4 py-3.5">
                                    <div className="flex items-center justify-center gap-2">
                                      {ACTIONS.map((act) => {
                                        const checked = effective[act.key];
                                        const isOverridden = checked !== roleDefault[act.key];
                                        const disabledByView =
                                          act.key !== "view" && !effective.view;
                                        const isDisabled = isAnyUserPermPending || disabledByView;
                                        const fieldKey =
                                          act.key === "view"
                                            ? "can_view"
                                            : act.key === "create"
                                              ? "can_create"
                                              : act.key === "edit"
                                                ? "can_edit"
                                                : "can_delete";
                                        return (
                                          <label
                                            key={act.key}
                                            title={
                                              disabledByView
                                                ? "Aktifkan izin View (V) terlebih dahulu"
                                                : undefined
                                            }
                                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-opacity ${
                                              isOverridden
                                                ? "border-amber-400 bg-amber-50 text-amber-950"
                                                : checked
                                                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                                  : "border-slate-200 bg-white text-slate-400"
                                            } ${
                                              isDisabled
                                                ? "cursor-not-allowed opacity-55"
                                                : "cursor-pointer hover:border-emerald-400"
                                            }`}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              disabled={isDisabled}
                                              onChange={async (e) => {
                                                const nextVal = e.target.checked;
                                                const payload =
                                                  act.key === "view" && !nextVal
                                                    ? {
                                                        module_code: mod,
                                                        can_view: roleDefault.view ? false : null,
                                                        can_create: roleDefault.create
                                                          ? false
                                                          : null,
                                                        can_edit: roleDefault.edit ? false : null,
                                                        can_delete: roleDefault.delete
                                                          ? false
                                                          : null,
                                                      }
                                                    : {
                                                        module_code: mod,
                                                        [fieldKey]:
                                                          nextVal === roleDefault[act.key]
                                                            ? null
                                                            : nextVal,
                                                      };
                                                setPendingUserModule(mod);
                                                try {
                                                  await updateUserPermMut.mutateAsync({
                                                    userId: selectedOverrideUser.user_id,
                                                    payload,
                                                  });
                                                  showToast(
                                                    act.key === "view" && !nextVal
                                                      ? `Izin khusus ${selectedOverrideUser.full_name} → ${mod} dinonaktifkan (V/C/E/D)`
                                                      : `Izin khusus ${selectedOverrideUser.full_name} → ${mod}.${act.key} diperbarui`,
                                                    "info",
                                                  );
                                                } catch (err) {
                                                  showToast(
                                                    err instanceof Error
                                                      ? err.message
                                                      : "Gagal menyimpan izin khusus.",
                                                    "error",
                                                  );
                                                } finally {
                                                  setPendingUserModule(null);
                                                }
                                              }}
                                              className="h-3.5 w-3.5 accent-emerald-800"
                                            />
                                            {act.short}
                                            {isOverridden && (
                                              <span className="ml-0.5 text-[10px] font-bold text-amber-700">
                                                *
                                              </span>
                                            )}
                                          </label>
                                        );
                                      })}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-2.5 text-[11px] text-slate-500">
                Tanda <strong className="text-amber-700">*</strong> menandakan izin khusus (
                <code>user_permissions</code>) yang berbeda dari default role dan langsung berlaku
                pada akses berikutnya.
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "logs" && (
        <div className="space-y-6">
          <div>
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              Log Aktivitas Sistem (Real-Time Audit Trail)
            </h2>
            <DataTable
              data={activityLogs}
              columns={activityColumns}
              rowKey={(l) => l.log_id}
              searchPlaceholder="Cari pengguna, referensi, atau keterangan..."
              searchKeys={(l) => `${l.actor_name} ${l.entity_ref} ${l.description} ${l.module_code}`}
              loading={auditLogsQuery.isLoading}
              error={auditLogsQuery.isError ? "Gagal memuat log aktivitas dari server." : null}
              onRetry={() => void auditLogsQuery.refetch()}
              retrying={auditLogsQuery.isFetching}
              emptyTitle="Belum ada aktivitas"
              filters={
                <>
                  <select
                    value={logModuleFilter}
                    onChange={(e) => setLogModuleFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                  >
                    <option value="ALL">Semua Modul</option>
                    {["AUTH", "USERS", "SALES", "SCM", "FINANCE", "HR", "ATTENDANCE"].map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={logActionFilter}
                    onChange={(e) => setLogActionFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                  >
                    <option value="ALL">Semua Aksi</option>
                    {[
                      "LOGIN",
                      "LOGOUT",
                      "CREATE",
                      "UPDATE",
                      "VERIFY",
                      "STATUS_CHANGE",
                      "CANCEL",
                      "DEACTIVATE",
                    ].map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </>
              }
            />
          </div>

          <div>
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              Riwayat Sesi Login (<code>session_logs</code>)
            </h2>
            <DataTable
              data={sessionLogs}
              columns={sessionColumns}
              rowKey={(s) => s.session_id}
              searchPlaceholder="Cari username atau ID sesi..."
              searchKeys={(s) => `${s.session_id} ${s.username} ${s.full_name}`}
              loading={auditLogsQuery.isLoading}
              error={auditLogsQuery.isError ? "Gagal memuat riwayat sesi dari server." : null}
              onRetry={() => void auditLogsQuery.refetch()}
              retrying={auditLogsQuery.isFetching}
            />
          </div>
        </div>
      )}

      <EmployeeFormModal
        open={modalMode !== null}
        mode={modalMode ?? "create"}
        isOwner={true}
        loading={createUserMut.isPending || updateUserMut.isPending}
        initialUser={editingUser}
        existingUsernames={users.map((u) => u.username)}
        onSubmit={handleSaveUser}
        onClose={() => {
          setModalMode(null);
          setEditingUser(null);
        }}
      />

      {/* Modal Reset Kata Sandi */}
      <Modal
        open={resetTarget !== null}
        onClose={() => setResetTarget(null)}
        title="Reset Kata Sandi"
        subtitle={
          resetTarget ? `${resetTarget.full_name} (@${resetTarget.username})` : undefined
        }
        size="md"
        preventClose={resetPasswordMut.isPending}
      >
        {resetTarget && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <FormField label="Kata Sandi Baru" required hint="Minimal 8 karakter">
              <div className="relative">
                <input
                  type={showNewPass ? "text" : "password"}
                  value={newPassword}
                  minLength={8}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-10 text-sm"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass((p) => !p)}
                  aria-label={showNewPass ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  {showNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </FormField>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
              <LoadingButton
                variant="secondary"
                onClick={() => setResetTarget(null)}
                disabled={resetPasswordMut.isPending}
                className="w-full sm:w-auto"
              >
                Batal
              </LoadingButton>
              <LoadingButton
                type="submit"
                variant="primary"
                loading={resetPasswordMut.isPending}
                loadingText="Menyimpan..."
                className="w-full sm:w-auto"
              >
                Simpan Sandi Baru
              </LoadingButton>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.status === "Aktif" ? "Nonaktifkan Akun Pengguna?" : "Aktifkan Akun Pengguna?"
        }
        description={
          toggleTarget?.status === "Aktif"
            ? `Akun ${toggleTarget.full_name} tidak akan bisa masuk ke sistem dan sesi aktifnya akan segera dihentikan, tetapi riwayat aktivitasnya tetap tersimpan.`
            : `Akun ${toggleTarget?.full_name} akan dapat login kembali ke Kelo-ERP.`
        }
        confirmLabel={toggleTarget?.status === "Aktif" ? "Ya, Nonaktifkan" : "Ya, Aktifkan"}
        danger={toggleTarget?.status === "Aktif"}
        loading={updateUserMut.isPending}
        onConfirm={confirmToggleStatus}
        onClose={() => setToggleTarget(null)}
      />
    </AppLayout>
  );
}
