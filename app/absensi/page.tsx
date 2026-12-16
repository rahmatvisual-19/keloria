"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  Settings,
  Users,
} from "lucide-react";
import { AppLayout } from "@/components/layouts/AppLayout";
import { useAuthSession } from "@/components/providers/AuthSessionProvider";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { CardGridSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import {
  AttendanceRowDto,
  AttendanceSettingDto,
  AttendanceSummaryDto,
  useAttendanceEmployeeOptionsQuery,
  useClockInMutation,
  useClockOutMutation,
  useManualAttendanceMutation,
  useMyAttendanceQuery,
  useTeamAttendanceQuery,
  useUpdateAttendanceSettingsMutation,
} from "@/lib/api/attendance";
import { formatDate } from "@/lib/client/format";
import {
  describeGeolocationError,
  formatDistanceLabel,
  readBrowserLocation,
} from "@/lib/client/geolocation";
import { AttendanceStatus } from "@/lib/types/domain";
import { getWibDateParts } from "@/modules/attendance/rules";

type AttendanceTab = "mine" | "team";

const DEFAULT_SETTINGS: AttendanceSettingDto = {
  setting_id: 1,
  work_start_time: "08:00",
  work_end_time: "17:00",
  late_tolerance_minutes: 30,
  early_leave_tolerance_minutes: 30,
  office_lat: null,
  office_lng: null,
  radius_meters: 300,
};

const EMPTY_SUMMARY: AttendanceSummaryDto = {
  Hadir: 0,
  Terlambat: 0,
  Izin: 0,
  Sakit: 0,
  Alpa: 0,
};

function formatTimeWib(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replaceAll(".", ":")} WIB`;
}

export default function AbsensiPage() {
  const { sessionUser, isManagerOrOwner } = useAuthSession();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<AttendanceTab>("mine");
  const [notes, setNotes] = useState("");
  const [readingGps, setReadingGps] = useState(false);
  const [readingSettingsGps, setReadingSettingsGps] = useState(false);
  const [todayKey, setTodayKey] = useState("");
  const [filterMonth, setFilterMonth] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");

  // Modal catat Izin / Sakit / Alpa (khusus Owner & Manager/SDM)
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualUserId, setManualUserId] = useState<number>(0);
  const [manualDate, setManualDate] = useState("");
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>("Izin");
  const [manualNotes, setManualNotes] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => {
      const wibToday = getWibDateParts().dateKey;
      setTodayKey(wibToday);
      setFilterMonth((prev) => prev || wibToday.slice(0, 7));
      setManualDate((prev) => prev || wibToday);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // Modal pengaturan jam kerja & radius (khusus Owner & Manager/SDM)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [formStart, setFormStart] = useState(DEFAULT_SETTINGS.work_start_time);
  const [formEnd, setFormEnd] = useState(DEFAULT_SETTINGS.work_end_time);
  const [formLateTol, setFormLateTol] = useState(String(DEFAULT_SETTINGS.late_tolerance_minutes));
  const [formEarlyTol, setFormEarlyTol] = useState(
    String(DEFAULT_SETTINGS.early_leave_tolerance_minutes),
  );
  const [formLat, setFormLat] = useState("");
  const [formLng, setFormLng] = useState("");
  const [formRadius, setFormRadius] = useState(String(DEFAULT_SETTINGS.radius_meters));

  const myQuery = useMyAttendanceQuery(
    filterMonth || undefined,
    Boolean(sessionUser && filterMonth),
  );
  const teamQuery = useTeamAttendanceQuery(
    { month: filterMonth || undefined, status: filterStatus },
    Boolean(sessionUser && isManagerOrOwner && filterMonth),
  );
  const employeesQuery = useAttendanceEmployeeOptionsQuery(
    Boolean(sessionUser && isManagerOrOwner),
  );

  const clockInMut = useClockInMutation();
  const clockOutMut = useClockOutMutation();
  const manualMut = useManualAttendanceMutation();
  const settingsMut = useUpdateAttendanceSettingsMutation();

  const effectiveTab: AttendanceTab = isManagerOrOwner ? activeTab : "mine";
  const activeSettings = myQuery.data?.settings ?? teamQuery.data?.settings ?? DEFAULT_SETTINGS;
  const todayRecord = myQuery.data?.today ?? null;
  const myRecords = myQuery.data?.items ?? [];
  const mySummary = myQuery.data?.summary ?? EMPTY_SUMMARY;
  const teamRecords = teamQuery.data?.items ?? [];
  const teamSummary = teamQuery.data?.summary ?? EMPTY_SUMMARY;

  const employeeOptions = useMemo(
    () => employeesQuery.data?.items ?? [],
    [employeesQuery.data],
  );
  const effectiveManualUserId = manualUserId || employeeOptions[0]?.user_id || 0;

  const handleClockIn = async () => {
    if (!sessionUser || clockInMut.isPending || readingGps) return;
    setReadingGps(true);
    try {
      const coords = await readBrowserLocation();
      setReadingGps(false);
      const saved = await clockInMut.mutateAsync({
        latitude: coords.lat,
        longitude: coords.lng,
        notes: notes.trim() || null,
      });
      setNotes("");
      if (saved.location_status === "Luar_Area") {
        showToast(
          `Absen masuk tercatat (${saved.status}) — Luar Area Kerja`,
          "info",
          saved.clock_in_distance_m !== null
            ? `Jarak dari lokasi kerja: ${formatDistanceLabel(saved.clock_in_distance_m)}.`
            : "Koordinat absen berada di luar radius lokasi kerja.",
        );
      } else if (saved.location_status === "GPS_Tidak_Aktif") {
        showToast(
          `Absen masuk tercatat (${saved.status}) — GPS Tidak Aktif`,
          "info",
          describeGeolocationError(coords.errorCode),
        );
      } else {
        showToast(`Absen masuk berhasil dicatat (${saved.status}).`);
      }
    } catch (err) {
      setReadingGps(false);
      showToast(err instanceof Error ? err.message : "Gagal mencatat absen masuk.", "error");
    }
  };

  const handleClockOut = async () => {
    if (!sessionUser || !todayRecord || clockOutMut.isPending || readingGps) return;
    setReadingGps(true);
    try {
      const coords = await readBrowserLocation();
      setReadingGps(false);
      const updated = await clockOutMut.mutateAsync({
        latitude: coords.lat,
        longitude: coords.lng,
        notes: notes.trim() || null,
      });
      setNotes("");
      if (updated.location_status === "Luar_Area") {
        const dist = updated.clock_out_distance_m ?? updated.clock_in_distance_m;
        showToast(
          updated.is_early_leave
            ? "Absen pulang tercatat (Pulang Cepat · Luar Area Kerja)"
            : "Absen pulang tercatat (Luar Area Kerja)",
          "info",
          dist !== null ? `Jarak dari lokasi kerja: ${formatDistanceLabel(dist)}.` : undefined,
        );
      } else if (updated.location_status === "GPS_Tidak_Aktif" && coords.errorCode) {
        showToast(
          updated.is_early_leave
            ? "Absen pulang tercatat (Pulang Cepat)"
            : "Absen pulang berhasil dicatat",
          "info",
          describeGeolocationError(coords.errorCode),
        );
      } else {
        showToast(
          updated.is_early_leave
            ? "Absen pulang tercatat (Pulang Cepat)."
            : "Absen pulang berhasil dicatat.",
        );
      }
    } catch (err) {
      setReadingGps(false);
      showToast(err instanceof Error ? err.message : "Gagal mencatat absen pulang.", "error");
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrOwner || !effectiveManualUserId) return;

    try {
      await manualMut.mutateAsync({
        user_id: effectiveManualUserId,
        attendance_date: manualDate,
        status: manualStatus,
        notes: manualNotes.trim() || null,
      });
      setManualModalOpen(false);
      setManualNotes("");
      showToast("Status kehadiran pegawai berhasil disimpan.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menyimpan status manual.", "error");
    }
  };

  const openSettingsModal = () => {
    setFormStart(activeSettings.work_start_time);
    setFormEnd(activeSettings.work_end_time);
    setFormLateTol(String(activeSettings.late_tolerance_minutes));
    setFormEarlyTol(String(activeSettings.early_leave_tolerance_minutes));
    setFormLat(activeSettings.office_lat !== null ? String(activeSettings.office_lat) : "");
    setFormLng(activeSettings.office_lng !== null ? String(activeSettings.office_lng) : "");
    setFormRadius(String(activeSettings.radius_meters));
    setSettingsOpen(true);
  };

  const handleUseCurrentCoords = async () => {
    setReadingSettingsGps(true);
    try {
      const coords = await readBrowserLocation();
      if (coords.lat === null || coords.lng === null) {
        showToast(
          "Gagal membaca lokasi GPS",
          "error",
          describeGeolocationError(coords.errorCode) ?? "GPS tidak tersedia atau izin lokasi ditolak.",
        );
        return;
      }
      setFormLat(String(coords.lat));
      setFormLng(String(coords.lng));
      showToast("Koordinat lokasi saat ini berhasil diisi.");
    } finally {
      setReadingSettingsGps(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrOwner) return;

    try {
      await settingsMut.mutateAsync({
        work_start_time: formStart,
        work_end_time: formEnd,
        late_tolerance_minutes: Number(formLateTol) || 0,
        early_leave_tolerance_minutes: Number(formEarlyTol) || 0,
        office_lat: formLat.trim() ? Number(formLat) : null,
        office_lng: formLng.trim() ? Number(formLng) : null,
        radius_meters: Number(formRadius) || 300,
      });
      setSettingsOpen(false);
      showToast("Pengaturan jam kerja & lokasi diperbarui.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menyimpan pengaturan.", "error");
    }
  };

  const myColumns: ColumnDef<AttendanceRowDto>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (r) => <span className="font-medium text-slate-900">{formatDate(r.attendance_date)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => {
        const missedClockOut =
          Boolean(todayKey) &&
          r.attendance_date < todayKey &&
          Boolean(r.clock_in_at) &&
          !r.clock_out_at;
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={r.status} />
            {r.is_early_leave && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                Pulang Cepat
              </span>
            )}
            {missedClockOut && (
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Belum Absen Pulang
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "clock_in",
      header: "Jam Masuk",
      render: (r) => <span className="tabular-nums text-slate-700">{formatTimeWib(r.clock_in_at)}</span>,
    },
    {
      key: "clock_out",
      header: "Jam Pulang",
      render: (r) => <span className="tabular-nums text-slate-700">{formatTimeWib(r.clock_out_at)}</span>,
    },
    {
      key: "location",
      header: "Lokasi GPS",
      render: (r) => {
        const distance = r.clock_in_distance_m ?? r.clock_out_distance_m;
        return (
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={r.location_status} />
              {distance !== null && (
                <span className="text-xs font-medium text-slate-600 tabular-nums">
                  ({formatDistanceLabel(distance)})
                </span>
              )}
            </div>
            {r.location_status === "Luar_Area" && (
              <p className="text-[11px] text-amber-800">
                {distance !== null
                  ? `Di luar radius kerja · jarak ${formatDistanceLabel(distance)}`
                  : "Absen di luar area tempat kerja"}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: "notes",
      header: "Catatan",
      render: (r) => <span className="text-xs text-slate-600">{r.notes ?? "-"}</span>,
    },
  ];

  const teamColumns: ColumnDef<AttendanceRowDto>[] = [
    {
      key: "employee",
      header: "Nama Pegawai / PKL",
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.employee_name ?? "-"}</p>
          <p className="text-xs text-slate-500">
            {r.role_name ?? "-"} · {r.employment_type ?? "-"}
          </p>
        </div>
      ),
    },
    ...myColumns,
  ];

  const hasClockedIn = Boolean(todayRecord?.clock_in_at);
  const hasClockedOut = Boolean(todayRecord?.clock_out_at);
  const isManualOnlyToday = Boolean(todayRecord && !todayRecord.clock_in_at);
  const submitting = readingGps || clockInMut.isPending || clockOutMut.isPending;

  return (
    <AppLayout>
      <PageHeader
        title="Absensi Kehadiran"
        description="Pencatatan kehadiran berbasis waktu server WIB dengan toleransi ±30 menit dan GPS non-blocking."
        actions={
          isManagerOrOwner ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openSettingsModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Settings className="h-4 w-4" />
                Jam Kerja &amp; Lokasi
              </button>
              <button
                type="button"
                onClick={() => setManualModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-800"
              >
                <Plus className="h-4 w-4" />
                Catat Izin / Sakit
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Tab navigasi: Anak PKL & Pegawai hanya melihat tab Absensi Saya */}
      {isManagerOrOwner && (
        <Tabs
          activeId={effectiveTab}
          onChange={setActiveTab}
          items={[
            {
              id: "mine",
              label: "Absensi Saya",
              icon: <CalendarCheck className="h-4 w-4" />,
            },
            {
              id: "team",
              label: "Rekap Kehadiran Tim",
              icon: <Users className="h-4 w-4" />,
            },
          ]}
        />
      )}

      {effectiveTab === "mine" && (
        <div className="space-y-6">
          {/* Kartu Absen Hari Ini */}
          {myQuery.isLoading ? (
            <div className="grid gap-5 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="mt-2 h-6 w-56" />
                <Skeleton className="mt-2 h-3.5 w-72 max-w-full" />
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <Skeleton className="h-20 rounded-xl" />
                  <Skeleton className="h-20 rounded-xl" />
                  <Skeleton className="h-20 rounded-xl" />
                </div>
                <Skeleton className="mt-5 h-10 w-48 rounded-xl" />
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <Skeleton className="h-5 w-36" />
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-20 rounded-xl" />
                  ))}
                </div>
              </div>
            </div>
          ) : myQuery.isError ? (
            <QueryErrorState
              title="Gagal memuat absensi hari ini"
              message="Tidak dapat mengambil status kehadiran dan riwayat absensi Anda."
              onRetry={() => void myQuery.refetch()}
              retrying={myQuery.isFetching}
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">
                    Kehadiran Hari Ini · {todayKey ? formatDate(todayKey) : "..."}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">
                    {sessionUser?.full_name}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Jam kerja: {activeSettings.work_start_time} – {activeSettings.work_end_time}{" "}
                    WIB (toleransi datang +{activeSettings.late_tolerance_minutes} mnt, pulang -
                    {activeSettings.early_leave_tolerance_minutes} mnt)
                  </p>
                </div>
                {todayRecord ? (
                  <StatusBadge status={todayRecord.status} />
                ) : (
                  <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                    Belum Absen
                  </span>
                )}
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <LogIn className="h-3.5 w-3.5 text-emerald-700" />
                    Jam Masuk
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                    {formatTimeWib(todayRecord?.clock_in_at)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <LogOut className="h-3.5 w-3.5 text-sky-700" />
                    Jam Pulang
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                    {formatTimeWib(todayRecord?.clock_out_at)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <MapPin className="h-3.5 w-3.5 text-amber-700" />
                    Status Lokasi
                  </p>
                  <div className="mt-1.5">
                    {todayRecord ? (
                      <div className="space-y-1">
                        <StatusBadge status={todayRecord.location_status} />
                        {(todayRecord.clock_in_distance_m ?? todayRecord.clock_out_distance_m) !==
                          null && (
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            Jarak:{" "}
                            {formatDistanceLabel(
                              (todayRecord.clock_in_distance_m ??
                                todayRecord.clock_out_distance_m)!,
                            )}
                          </p>
                        )}
                      </div>
                    ) : (
                      <span className="text-sm font-medium text-slate-500">-</span>
                    )}
                  </div>
                </div>
              </div>

              {!hasClockedOut && !isManualOnlyToday && (
                <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                  <FormField label="Catatan Singkat (Opsional)">
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Contoh: Kirim pesanan B2B ke Bekasi / datang lebih awal"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
                    />
                  </FormField>

                  <div className="flex flex-wrap items-center gap-3">
                    {!hasClockedIn ? (
                      <LoadingButton
                        type="button"
                        variant="primary"
                        loading={submitting}
                        loadingText={readingGps ? "Mengambil lokasi..." : "Mencatat..."}
                        icon={<LogIn className="h-4 w-4" />}
                        onClick={handleClockIn}
                        className="rounded-xl px-5 py-2.5"
                      >
                        Absen Masuk Sekarang
                      </LoadingButton>
                    ) : (
                      <LoadingButton
                        type="button"
                        variant="primary"
                        loading={submitting}
                        loadingText={readingGps ? "Mengambil lokasi..." : "Mencatat..."}
                        icon={<LogOut className="h-4 w-4" />}
                        onClick={handleClockOut}
                        className="rounded-xl bg-sky-700 px-5 py-2.5 hover:bg-sky-600"
                      >
                        Absen Pulang Sekarang
                      </LoadingButton>
                    )}
                    <p className="text-xs text-slate-500">
                      GPS bersifat informatif dan tidak memblokir absen jika sinyal lemah.
                    </p>
                  </div>
                </div>
              )}

              {(hasClockedOut || isManualOnlyToday) && (
                <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>
                    {isManualOnlyToday
                      ? `Kehadiran hari ini telah dicatat sebagai ${todayRecord?.status}.`
                      : "Absen masuk dan pulang hari ini sudah lengkap tercatat."}
                  </span>
                </div>
              )}
            </div>

            {/* Ringkasan Bulan (lengkap 5 status enum + Total) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Ringkasan Bulan</h3>
                <Clock className="h-4 w-4 text-emerald-800" />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                  <p className="text-xs text-emerald-800">Hadir</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-950">{mySummary.Hadir}</p>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
                  <p className="text-xs text-amber-800">Terlambat</p>
                  <p className="mt-1 text-2xl font-bold text-amber-950">{mySummary.Terlambat}</p>
                </div>
                <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
                  <p className="text-xs text-sky-800">Izin</p>
                  <p className="mt-1 text-2xl font-bold text-sky-950">{mySummary.Izin}</p>
                </div>
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
                  <p className="text-xs text-indigo-800">Sakit</p>
                  <p className="mt-1 text-2xl font-bold text-indigo-950">{mySummary.Sakit}</p>
                </div>
                <div className="rounded-xl border border-red-100 bg-red-50/60 p-3">
                  <p className="text-xs text-red-700">Alpa</p>
                  <p className="mt-1 text-2xl font-bold text-red-900">{mySummary.Alpa}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-600">Total Hari</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{myRecords.length}</p>
                </div>
              </div>
            </div>
          </div>
          )}

          {/* Tabel Riwayat Pribadi */}
          <DataTable
            data={myRecords}
            columns={myColumns}
            rowKey={(r) => r.attendance_id}
            loading={myQuery.isLoading}
            error={myQuery.isError ? "Gagal memuat riwayat absensi pribadi." : null}
            onRetry={() => void myQuery.refetch()}
            retrying={myQuery.isFetching}
            emptyTitle="Belum ada riwayat absensi"
            emptyDescription="Riwayat kehadiran Anda pada bulan terpilih akan tampil di sini."
            filters={
              <input
                type="month"
                aria-label="Filter bulan absensi"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-emerald-700 focus:outline-none"
              />
            }
          />
        </div>
      )}

      {effectiveTab === "team" && isManagerOrOwner && (
        <div className="space-y-4">
          {/* 5 Kartu Ringkasan Tim dari API summary */}
          {teamQuery.isLoading ? (
            <CardGridSkeleton count={5} columns={5} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-emerald-800">Hadir</p>
                <p className="mt-1 text-2xl font-bold text-emerald-950">{teamSummary.Hadir}</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-amber-800">Terlambat</p>
                <p className="mt-1 text-2xl font-bold text-amber-950">{teamSummary.Terlambat}</p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-sky-800">Izin</p>
                <p className="mt-1 text-2xl font-bold text-sky-950">{teamSummary.Izin}</p>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-indigo-800">Sakit</p>
                <p className="mt-1 text-2xl font-bold text-indigo-950">{teamSummary.Sakit}</p>
              </div>
              <div className="rounded-xl border border-red-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-red-700">Alpa</p>
                <p className="mt-1 text-2xl font-bold text-red-900">{teamSummary.Alpa}</p>
              </div>
            </div>
          )}

          <DataTable
            data={teamRecords}
            columns={teamColumns}
            rowKey={(r) => r.attendance_id}
            searchPlaceholder="Cari nama atau username pegawai..."
            searchKeys={(r) => `${r.employee_name ?? ""} ${r.username ?? ""} ${r.role_name ?? ""}`}
            loading={teamQuery.isLoading}
            error={teamQuery.isError ? "Gagal memuat rekap kehadiran tim." : null}
            onRetry={() => void teamQuery.refetch()}
            retrying={teamQuery.isFetching}
            emptyTitle="Belum ada data kehadiran tim"
            emptyDescription="Data absen masuk, pulang, maupun izin/sakit tim akan muncul di sini."
            filters={
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="month"
                  aria-label="Filter bulan tim"
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-emerald-700 focus:outline-none"
                />
                <select
                  aria-label="Filter status kehadiran"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-emerald-700 focus:outline-none"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="Hadir">Hadir</option>
                  <option value="Terlambat">Terlambat</option>
                  <option value="Izin">Izin</option>
                  <option value="Sakit">Sakit</option>
                  <option value="Alpa">Alpa</option>
                </select>
              </div>
            }
          />
        </div>
      )}

      {/* Modal Catat Izin / Sakit / Alpa */}
      <Modal
        open={manualModalOpen && isManagerOrOwner}
        onClose={() => setManualModalOpen(false)}
        title="Catat Status Kehadiran"
        size="md"
        preventClose={manualMut.isPending}
      >
        <form onSubmit={handleSaveManual} className="space-y-4">
          <FormField label="Pegawai / Anak PKL" required>
            <select
              value={effectiveManualUserId}
              onChange={(e) => setManualUserId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
              required
            >
              {employeeOptions.length === 0 ? (
                <option value="">Memuat daftar pegawai...</option>
              ) : (
                employeeOptions.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.full_name} ({u.role_name})
                  </option>
                ))
              )}
            </select>
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Tanggal" required>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                required
              />
            </FormField>
            <FormField label="Status" required>
              <select
                value={manualStatus}
                onChange={(e) => setManualStatus(e.target.value as AttendanceStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
              >
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
                <option value="Hadir">Hadir</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Alpa">Alpa</option>
              </select>
            </FormField>
          </div>

          <FormField label="Keterangan">
            <textarea
              rows={2}
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="Contoh: Izin keperluan keluarga / surat dokter"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
            />
          </FormField>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
            <LoadingButton
              variant="secondary"
              onClick={() => setManualModalOpen(false)}
              disabled={manualMut.isPending}
              className="w-full sm:w-auto"
            >
              Batal
            </LoadingButton>
            <LoadingButton
              type="submit"
              variant="primary"
              loading={manualMut.isPending}
              loadingText="Menyimpan..."
              disabled={!effectiveManualUserId}
              className="w-full sm:w-auto"
            >
              Simpan Status
            </LoadingButton>
          </div>
        </form>
      </Modal>

      {/* Modal Pengaturan Jam Kerja & Lokasi */}
      <Modal
        open={settingsOpen && isManagerOrOwner}
        onClose={() => setSettingsOpen(false)}
        title="Pengaturan Jam Kerja & Lokasi"
        size="lg"
        preventClose={settingsMut.isPending}
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Jam Masuk (WIB)" required>
              <input
                type="time"
                value={formStart}
                onChange={(e) => setFormStart(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                required
              />
            </FormField>
            <FormField label="Jam Pulang (WIB)" required>
              <input
                type="time"
                value={formEnd}
                onChange={(e) => setFormEnd(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                required
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Toleransi Datang (menit)" required>
              <input
                type="number"
                min={0}
                max={180}
                value={formLateTol}
                onChange={(e) => setFormLateTol(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                required
              />
            </FormField>
            <FormField label="Toleransi Pulang (menit)" required>
              <input
                type="number"
                min={0}
                max={180}
                value={formEarlyTol}
                onChange={(e) => setFormEarlyTol(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                required
              />
            </FormField>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Titik Lokasi Kerja (Opsional)
              </span>
              <LoadingButton
                type="button"
                variant="secondary"
                size="sm"
                loading={readingSettingsGps}
                loadingText="Membaca GPS..."
                icon={<MapPin className="h-3.5 w-3.5 text-emerald-800" />}
                onClick={handleUseCurrentCoords}
              >
                Gunakan Lokasi Saya Saat Ini
              </LoadingButton>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <FormField label="Latitude">
                <input
                  type="text"
                  value={formLat}
                  onChange={(e) => setFormLat(e.target.value)}
                  placeholder="-6.200000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </FormField>
              <FormField label="Longitude">
                <input
                  type="text"
                  value={formLng}
                  onChange={(e) => setFormLng(e.target.value)}
                  placeholder="106.800000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </FormField>
              <FormField label="Radius (meter)">
                <input
                  type="number"
                  min={10}
                  max={10000}
                  value={formRadius}
                  onChange={(e) => setFormRadius(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </FormField>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
            <LoadingButton
              variant="secondary"
              onClick={() => setSettingsOpen(false)}
              disabled={settingsMut.isPending}
              className="w-full sm:w-auto"
            >
              Batal
            </LoadingButton>
            <LoadingButton
              type="submit"
              variant="primary"
              loading={settingsMut.isPending}
              loadingText="Menyimpan..."
              className="w-full sm:w-auto"
            >
              Simpan Pengaturan
            </LoadingButton>
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
