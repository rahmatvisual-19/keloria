"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/client/http";
import { PaginatedPayload } from "@/lib/response";
import {
  AttendanceLocationStatus,
  AttendanceStatus,
  EmploymentType,
  RoleName,
} from "@/lib/types/domain";
import { queryKeys } from "./queryKeys";

export interface AttendanceSettingDto {
  setting_id: number;
  work_start_time: string;
  work_end_time: string;
  late_tolerance_minutes: number;
  early_leave_tolerance_minutes: number;
  office_lat: number | null;
  office_lng: number | null;
  radius_meters: number;
}

export interface AttendanceRowDto {
  attendance_id: number;
  user_id: number;
  attendance_date: string;
  status: AttendanceStatus;
  clock_in_at: string | null;
  clock_out_at: string | null;
  clock_in_lat: number | null;
  clock_in_lng: number | null;
  clock_out_lat: number | null;
  clock_out_lng: number | null;
  clock_in_distance_m: number | null;
  clock_out_distance_m: number | null;
  location_status: AttendanceLocationStatus;
  is_early_leave: boolean;
  notes: string | null;
  recorded_by: number | null;
  recorded_by_name: string | null;
  employee_name?: string;
  username?: string;
  employment_type?: EmploymentType;
  role_name?: RoleName;
}

export type AttendanceSummaryDto = Record<AttendanceStatus, number>;

export interface MyAttendanceResponseDto {
  settings: AttendanceSettingDto;
  today: AttendanceRowDto | null;
  items: AttendanceRowDto[];
  summary: AttendanceSummaryDto;
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface TeamAttendanceResponseDto {
  settings: AttendanceSettingDto;
  items: AttendanceRowDto[];
  summary: AttendanceSummaryDto;
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface AttendanceEmployeeOption {
  user_id: number;
  full_name: string;
  username: string;
  role_name: RoleName;
  employment_type: EmploymentType;
  status: string;
}

export function useMyAttendanceQuery(month?: string, enabled = true) {
  const sp = new URLSearchParams({ limit: "50" });
  if (month) sp.set("month", month);
  return useQuery({
    queryKey: [...queryKeys.attendanceMe, month ?? "all"],
    queryFn: () => http.get<MyAttendanceResponseDto>(`/api/v1/attendances/me?${sp.toString()}`),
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
    queryFn: () => http.get<TeamAttendanceResponseDto>(`/api/v1/attendances?${sp.toString()}`),
    enabled,
  });
}

export function useAttendanceEmployeeOptionsQuery(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.employees, "attendance-options"],
    queryFn: () =>
      http.get<PaginatedPayload<AttendanceEmployeeOption>>(
        "/api/v1/hr/employees?status=Aktif&limit=100",
      ),
    enabled,
  });
}

export function useClockInMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      latitude?: number | null;
      longitude?: number | null;
      notes?: string | null;
    }) => http.post<AttendanceRowDto>("/api/v1/attendances/clock-in", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attendanceMe });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
    },
  });
}

export function useClockOutMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      latitude?: number | null;
      longitude?: number | null;
      notes?: string | null;
    }) => http.post<AttendanceRowDto>("/api/v1/attendances/clock-out", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attendanceMe });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
    },
  });
}

export function useManualAttendanceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      user_id: number;
      attendance_date?: string;
      status: AttendanceStatus;
      notes?: string | null;
    }) => http.post<AttendanceRowDto>("/api/v1/attendances/manual", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attendanceMe });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
    },
  });
}

export function useUpdateAttendanceSettingsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      work_start_time: string;
      work_end_time: string;
      late_tolerance_minutes: number;
      early_leave_tolerance_minutes: number;
      office_lat: number | null;
      office_lng: number | null;
      radius_meters: number;
    }) => http.patch<AttendanceSettingDto>("/api/v1/attendances/settings", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attendanceMe });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceTeam });
      qc.invalidateQueries({ queryKey: queryKeys.attendanceSettings });
    },
  });
}
