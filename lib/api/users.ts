"use client";

import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import { queryKeys } from "./queryKeys";

export function useUsersQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.users,
    queryFn: () => http.get<PaginatedPayload<unknown>>("/api/v1/users"),
    enabled,
  });
}

export function useRolePermissionsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.rolePermissions,
    queryFn: () => http.get<unknown[]>("/api/v1/roles/permissions"),
    enabled,
  });
}

