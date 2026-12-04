"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { SessionUser } from "@/lib/types/domain";
import { queryKeys } from "./queryKeys";

export function useMeQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => http.get<SessionUser>("/api/v1/auth/me", { skipAuthRedirect: true }),
    enabled,
    retry: false,
  });
}

export function useLoginMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { username: string; password: string }) =>
      http.post<SessionUser>("/api/v1/auth/login", payload, { skipAuthRedirect: true }),
    onSuccess: (user) => {
      qc.setQueryData(queryKeys.me, user);
    },
  });
}

export function useLogoutMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => http.post<{ logged_out: boolean }>("/api/v1/auth/logout"),
    onSuccess: () => {
      qc.clear();
    },
  });
}

