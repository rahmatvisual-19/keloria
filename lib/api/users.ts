"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import {
  EmploymentType,
  ModuleCode,
  PayScheme,
  PermissionMatrix,
  RoleName,
  UserStatus,
} from "@/lib/types/domain";
import { queryKeys } from "./queryKeys";

export interface ApiUserRow {
  user_id: number;
  role_id: number;
  role_name: RoleName;
  full_name: string;
  username: string;
  phone: string | null;
  employment_type: EmploymentType;
  pay_scheme: PayScheme;
  base_salary: string;
  start_date: string | null;
  end_date: string | null;
  status: UserStatus;
  last_login: string | null;
  has_permission_override?: boolean;
}

export interface ApiRoleMatrixItem {
  role_id: number;
  role_name: RoleName;
  is_locked: boolean;
  permissions: {
    role_permission_id: number;
    module_id: number;
    module_code: ModuleCode;
    module_name: string;
    can_view: boolean;
    can_create: boolean;
    can_edit: boolean;
    can_delete: boolean;
  }[];
}

export interface ApiUserPermissionsDetail {
  user_id: number;
  username: string;
  full_name: string;
  role_name: RoleName;
  has_override: boolean;
  role_default: PermissionMatrix;
  effective: PermissionMatrix;
}

export interface ApiAuditLogsPayload {
  activity_logs: {
    log_id: number;
    timestamp: string;
    actor_name: string;
    actor_role: string;
    module_code: string;
    action: string;
    entity_ref: string;
    description: string;
  }[];
  activity_meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  session_logs: {
    session_id: string;
    username: string;
    full_name: string;
    role_name: string;
    login_at: string;
    logout_at: string | null;
    status: string;
  }[];
}

export function useUsersQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.users,
    queryFn: () => http.get<PaginatedPayload<ApiUserRow>>("/api/v1/users?limit=100"),
    enabled,
  });
}

export function useCreateUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      http.post<ApiUserRow>("/api/v1/users", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.users });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useUpdateUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: number; payload: Record<string, unknown> }) =>
      http.patch<ApiUserRow>(`/api/v1/users/${userId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.users });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useResetUserPasswordMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, newPassword }: { userId: number; newPassword: string }) =>
      http.post<{ user_id: number; reset: boolean }>(`/api/v1/users/${userId}/reset-password`, {
        new_password: newPassword,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useRolePermissionsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.rolePermissions,
    queryFn: () => http.get<ApiRoleMatrixItem[]>("/api/v1/roles/permissions"),
    enabled,
  });
}

export function useUpdateRolePermissionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      role_id: number;
      module_id: number;
      can_view: boolean;
      can_create: boolean;
      can_edit: boolean;
      can_delete: boolean;
    }) => http.patch<unknown>("/api/v1/roles/permissions", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.rolePermissions });
      qc.invalidateQueries({ queryKey: ["users", "permissions"] });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
      qc.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useUserPermissionsQuery(userId: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.userPermissions(userId),
    queryFn: () => http.get<ApiUserPermissionsDetail>(`/api/v1/users/${userId}/permissions`),
    enabled: enabled && userId > 0,
  });
}

export function useUpdateUserPermissionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      payload,
    }: {
      userId: number;
      payload: {
        module_code: ModuleCode;
        can_view?: boolean | null;
        can_create?: boolean | null;
        can_edit?: boolean | null;
        can_delete?: boolean | null;
      };
    }) => http.patch<ApiUserPermissionsDetail>(`/api/v1/users/${userId}/permissions`, payload),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: queryKeys.userPermissions(vars.userId) });
      qc.invalidateQueries({ queryKey: queryKeys.users });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useResetUserPermissionsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) =>
      http.delete<ApiUserPermissionsDetail>(`/api/v1/users/${userId}/permissions`),
    onSuccess: (_data, userId) => {
      qc.invalidateQueries({ queryKey: queryKeys.userPermissions(userId) });
      qc.invalidateQueries({ queryKey: queryKeys.users });
      qc.invalidateQueries({ queryKey: queryKeys.userLogs });
    },
  });
}

export function useAuditLogsQuery(
  params?: { module_code?: string; action?: string; search?: string },
  enabled = true,
) {
  const sp = new URLSearchParams({ limit: "50" });
  if (params?.module_code && params.module_code !== "ALL") {
    sp.set("module_code", params.module_code);
  }
  if (params?.action && params.action !== "ALL") {
    sp.set("action", params.action);
  }
  if (params?.search) {
    sp.set("search", params.search);
  }
  return useQuery({
    queryKey: [...queryKeys.userLogs, params],
    queryFn: () => http.get<ApiAuditLogsPayload>(`/api/v1/users/logs?${sp.toString()}`),
    enabled,
  });
}
