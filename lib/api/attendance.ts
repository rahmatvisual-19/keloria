"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { queryKeys } from "./queryKeys";

export function useMyAttendanceQuery(month?: string, enabled = true) {
  const sp = new URLSearchParams({ limit: "50" });
  if (month) sp.set("month", month);
  return useQuery({
    queryKey: [...queryKeys.attendanceMe, month ?? "all"],
    queryFn: () => http.get<unknown>(`/api/v1/attendances/me?${sp.toString()}`),
    enabled,
  });
}

export function useTeamAttendanceQuery(
  params?: { month?: string; status?: string; search?: string },
  enabled = true,
) {
  const sp = new URLSearchParams({ limit: "100" });
  if (params?.month) sp.set("month", params.month);
  if (params?.status && params.status !== "ALL") sp.set("status", params.status);
  if (params?.search) sp.set("search", params.search);
  return useQuery({
    queryKey: [...queryKeys.attendanceTeam, params],
    queryFn: () => http.get<unknown>(`/api/v1/attendances?${sp.toString()}`),
    enabled,
  });
}

export function useClockInMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { latitude?: number | null; longitude?: number | null; notes?: string | null }) =>
      http.post<unknown>("/api/v1/attendances/clock-in", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attendanceMe });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
    },
  });
}

export function useClockOutMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { latitude?: number | null; longitude?: number | null; notes?: string | null }) =>
      http.post<unknown>("/api/v1/attendances/clock-out", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attendanceMe });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
    },
  });
}

export function useManualAttendanceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      http.post<unknown>("/api/v1/attendances/manual", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attendanceMe });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
    },
  });
}

export function useUpdateAttendanceSettingsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      http.patch<unknown>("/api/v1/attendances/settings", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attendanceMe });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceSettings });
    },
  });
}

