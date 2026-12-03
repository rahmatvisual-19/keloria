"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  X,
} from "lucide-react";
import { AppLayout } from "@/components/layouts/AppLayout";
import { useAppStore } from "@/components/providers/AppStoreProvider";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { FormField } from "@/components/ui/FormField";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/client/format";
import { apiRequest } from "@/lib/client/http";
import { MockAttendance, MockAttendanceSetting } from "@/lib/mock/data";
import { AttendanceStatus } from "@/lib/types/domain";
import {
  evaluateClockInStatus,
  evaluateClockOutEarlyLeave,
  evaluateLocationStatus,
  getWibDateParts,
} from "@/modules/attendance/rules";

type AttendanceTab = "mine" | "team";

interface AttendanceApiListPayload {
  settings: MockAttendanceSetting;
  today?: MockAttendance | null;
  items: MockAttendance[];
}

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

function readBrowserLocation(): Promise<{ lat: number | null; lng: number | null }> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve({ lat: null, lng: null });
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(7)),
          lng: Number(pos.coords.longitude.toFixed(7)),
        });
      },
      () => resolve({ lat: null, lng: null }),
      { enableHighAccuracy: false, timeout: 4500, maximumAge: 60000 },
    );
  });
}

export default function AbsensiPage() {
  const {
    currentUser,
    isManagerOrOwner,
    users,
    attendances,
    setAttendances,
    attendanceSettings,
    setAttendanceSettings,
    logActivity,
  } = useAppStore();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<AttendanceTab>("mine");

  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [filterMonth, setFilterMonth] = useState(() => getWibDateParts().dateKey.slice(0, 7));
  const [filterStatus, setFilterStatus] = useState<string>("ALL");

  // Modal catat Izin / Sakit / Alpa (khusus Owner & Manager/SDM)
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualUserId, setManualUserId] = useState<number>(3);
  const [manualDate, setManualDate] = useState(() => getWibDateParts().dateKey);
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>("Izin");
  const [manualNotes, setManualNotes] = useState("");

  // Modal pengaturan jam kerja & radius (khusus Owner & Manager/SDM)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [formStart, setFormStart] = useState(attendanceSettings.work_start_time);
  const [formEnd, setFormEnd] = useState(attendanceSettings.work_end_time);
  const [formLateTol, setFormLateTol] = useState(String(attendanceSettings.late_tolerance_minutes));
  const [formEarlyTol, setFormEarlyTol] = useState(
    String(attendanceSettings.early_leave_tolerance_minutes),
  );
  const [formLat, setFormLat] = useState(
    attendanceSettings.office_lat !== null ? String(attendanceSettings.office_lat) : "",
  );
  const [formLng, setFormLng] = useState(
    attendanceSettings.office_lng !== null ? String(attendanceSettings.office_lng) : "",
  );
  const [formRadius, setFormRadius] = useState(String(attendanceSettings.radius_meters));

  const { data: liveData, refetch: fetchLiveAttendance } = useQuery({
    queryKey: ["attendances", "live", currentUser?.user_id, isManagerOrOwner],
    retry: false,
    queryFn: async () => {
      try {
        const meRes = await apiRequest<AttendanceApiListPayload>("/api/v1/attendances/me?limit=50", {
          skipAuthRedirect: true,
        });
        let teamItems: MockAttendance[] = [];
        if (isManagerOrOwner) {
          const teamRes = await apiRequest<AttendanceApiListPayload>(
            "/api/v1/attendances?limit=100",
            { skipAuthRedirect: true },
          );
          teamItems = teamRes.items;
        }
        return {
          live: true as const,
          settings: meRes.settings,
          today: meRes.today ?? null,
          myItems: meRes.items,
          teamItems,
        };
      } catch {
        return { live: false as const };
      }
    },
  });

  const liveMode = Boolean(liveData?.live);
  const liveSettings = liveData?.live ? liveData.settings : null;
  const liveToday = liveData?.live ? liveData.today : null;
  const liveMyItems = useMemo(
    () => (liveData?.live ? liveData.myItems : []),
    [liveData],
  );
  const liveTeamItems = useMemo(
    () => (liveData?.live ? liveData.teamItems : []),
    [liveData],
  );

  const effectiveTab: AttendanceTab = isManagerOrOwner ? activeTab : "mine";
  const activeSettings = liveMode && liveSettings ? liveSettings : attendanceSettings;
  const todayKey = getWibDateParts().dateKey;

  const myRecords = useMemo(() => {
    const base = liveMode
      ? liveMyItems
      : attendances.filter((a) => a.user_id === currentUser?.user_id);

    return base
      .filter((a) => !filterMonth || a.attendance_date.startsWith(filterMonth))
      .sort((a, b) => b.attendance_date.localeCompare(a.attendance_date));
  }, [liveMode, liveMyItems, attendances, currentUser?.user_id, filterMonth]);

  const todayRecord = useMemo(() => {
    if (liveMode) return liveToday;
    return (
      attendances.find(
        (a) => a.user_id === currentUser?.user_id && a.attendance_date === todayKey,
      ) ?? null
    );
  }, [liveMode, liveToday, attendances, currentUser?.user_id, todayKey]);

  const teamRecords = useMemo(() => {
    const base = liveMode ? liveTeamItems : attendances;
    return base
      .filter((a) => {
        if (filterMonth && !a.attendance_date.startsWith(filterMonth)) return false;
        if (filterStatus !== "ALL" && a.status !== filterStatus) return false;
        return true;
      })
      .sort((a, b) => b.attendance_date.localeCompare(a.attendance_date));
  }, [liveMode, liveTeamItems, attendances, filterMonth, filterStatus]);

  const mySummary = useMemo(() => {
    return myRecords.reduce(
      (acc, r) => {
        acc[r.status] = (acc[r.status] ?? 0) + 1;
        return acc;
      },
      { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 } as Record<AttendanceStatus, number>,
    );
  }, [myRecords]);

  const handleClockIn = async () => {
    if (!currentUser || submitting) return;
    setSubmitting(true);

    try {
      const coords = await readBrowserLocation();

      if (liveMode) {
        await apiRequest<MockAttendance>("/api/v1/attendances/clock-in", {
          method: "POST",
          body: {
            latitude: coords.lat,
            longitude: coords.lng,
            notes: notes.trim() || null,
          },
        });
        await fetchLiveAttendance();
        setNotes("");
        showToast("Absen masuk berhasil dicatat.");
        return;
      }

      if (todayRecord) {
        showToast("Anda sudah mencatat kehadiran hari ini.", "info");
        return;
      }

      const now = new Date();
      const status = evaluateClockInStatus(
        now,
        activeSettings.work_start_time,
        activeSettings.late_tolerance_minutes,
      );
      const loc = evaluateLocationStatus({
        lat: coords.lat,
        lng: coords.lng,
        officeLat: activeSettings.office_lat,
        officeLng: activeSettings.office_lng,
        radiusMeters: activeSettings.radius_meters,
      });

      const nextId =
        attendances.length > 0 ? Math.max(...attendances.map((a) => a.attendance_id)) + 1 : 1;

      const created: MockAttendance = {
        attendance_id: nextId,
        user_id: currentUser.user_id,
        employee_name: currentUser.full_name,
        username: currentUser.username,
        role_name: currentUser.role_name,
        employment_type: currentUser.employment_type,
        attendance_date: todayKey,
        status,
        clock_in_at: now.toISOString(),
        clock_out_at: null,
        clock_in_lat: coords.lat,
        clock_in_lng: coords.lng,
        clock_out_lat: null,
        clock_out_lng: null,
        clock_in_distance_m: loc.distanceMeters,
        clock_out_distance_m: null,
        location_status: loc.locationStatus,
        is_early_leave: false,
        notes: notes.trim() || null,
      };

      setAttendances((prev) => [created, ...prev]);
      logActivity(
        "HR",
        "CREATE",
        `ABS-${todayKey}`,
        `Absen masuk (${status}) pada ${formatTimeWib(created.clock_in_at)}.`,
      );
      setNotes("");
      showToast(`Absen masuk tercatat (${status}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mencatat absen masuk.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleClockOut = async () => {
    if (!currentUser || !todayRecord || submitting) return;
    setSubmitting(true);

    try {
      const coords = await readBrowserLocation();

      if (liveMode) {
        await apiRequest<MockAttendance>("/api/v1/attendances/clock-out", {
          method: "POST",
          body: {
            latitude: coords.lat,
            longitude: coords.lng,
            notes: notes.trim() || null,
          },
        });
        await fetchLiveAttendance();
        setNotes("");
        showToast("Absen pulang berhasil dicatat.");
        return;
      }

      const now = new Date();
      const isEarly = evaluateClockOutEarlyLeave(
        now,
        activeSettings.work_end_time,
        activeSettings.early_leave_tolerance_minutes,
      );
      const loc = evaluateLocationStatus({
        lat: coords.lat,
        lng: coords.lng,
        officeLat: activeSettings.office_lat,
        officeLng: activeSettings.office_lng,
        radiusMeters: activeSettings.radius_meters,
      });

      const nextLocStatus =
        loc.locationStatus === "Luar_Area"
          ? "Luar_Area"
          : todayRecord.location_status === "GPS_Tidak_Aktif" && loc.locationStatus === "Di_Area"
            ? "Di_Area"
            : todayRecord.location_status;

      setAttendances((prev) =>
        prev.map((a) =>
          a.attendance_id === todayRecord.attendance_id
            ? {
                ...a,
                clock_out_at: now.toISOString(),
                clock_out_lat: coords.lat,
                clock_out_lng: coords.lng,
                clock_out_distance_m: loc.distanceMeters,
                location_status: nextLocStatus,
                is_early_leave: isEarly,
                notes: notes.trim()
                  ? a.notes
                    ? `${a.notes} | Pulang: ${notes.trim()}`
                    : notes.trim()
                  : a.notes,
              }
            : a,
        ),
      );
      logActivity(
        "HR",
        "UPDATE",
        `ABS-${todayKey}`,
        `Absen pulang pada ${formatTimeWib(now.toISOString())}${isEarly ? " (Pulang Cepat)" : ""}.`,
      );
      setNotes("");
      showToast(isEarly ? "Absen pulang tercatat (Pulang Cepat)." : "Absen pulang berhasil dicatat.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mencatat absen pulang.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrOwner) return;

    try {
      if (liveMode) {
        await apiRequest("/api/v1/attendances/manual", {
          method: "POST",
          body: {
            user_id: manualUserId,
            attendance_date: manualDate,
            status: manualStatus,
            notes: manualNotes.trim() || null,
          },
        });
        await fetchLiveAttendance();
      } else {
        const target = users.find((u) => u.user_id === manualUserId);
        if (!target) {
          showToast("Pegawai tidak ditemukan.", "error");
          return;
        }
        setAttendances((prev) => {
          const existing = prev.find(
            (a) => a.user_id === manualUserId && a.attendance_date === manualDate,
          );
          if (existing) {
            return prev.map((a) =>
              a.attendance_id === existing.attendance_id
                ? { ...a, status: manualStatus, notes: manualNotes.trim() || a.notes }
                : a,
            );
          }
          const nextId =
            prev.length > 0 ? Math.max(...prev.map((a) => a.attendance_id)) + 1 : 1;
          return [
            {
              attendance_id: nextId,
              user_id: target.user_id,
              employee_name: target.full_name,
              username: target.username,
              role_name: target.role_name,
              employment_type: target.employment_type,
              attendance_date: manualDate,
              status: manualStatus,
              clock_in_at: null,
              clock_out_at: null,
              clock_in_lat: null,
              clock_in_lng: null,
              clock_out_lat: null,
              clock_out_lng: null,
              clock_in_distance_m: null,
              clock_out_distance_m: null,
              location_status: "GPS_Tidak_Aktif",
              is_early_leave: false,
              notes: manualNotes.trim() || null,
            },
            ...prev,
          ];
        });
        logActivity(
          "HR",
          "UPDATE",
          `ABS-${manualDate}`,
          `Mencatat status ${manualStatus} untuk ${target.full_name} (${manualDate}).`,
        );
      }

      setManualModalOpen(false);
      setManualNotes("");
      showToast("Status kehadiran berhasil disimpan.");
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
    const coords = await readBrowserLocation();
    if (coords.lat === null || coords.lng === null) {
      showToast("GPS tidak tersedia atau izin lokasi ditolak.", "error");
      return;
    }
    setFormLat(String(coords.lat));
    setFormLng(String(coords.lng));
    showToast("Koordinat lokasi saat ini berhasil diisi.");
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrOwner) return;

    const payload: MockAttendanceSetting = {
      setting_id: 1,
      work_start_time: formStart,
      work_end_time: formEnd,
      late_tolerance_minutes: Number(formLateTol) || 0,
      early_leave_tolerance_minutes: Number(formEarlyTol) || 0,
      office_lat: formLat.trim() ? Number(formLat) : null,
      office_lng: formLng.trim() ? Number(formLng) : null,
      radius_meters: Number(formRadius) || 300,
    };

    try {
      if (liveMode) {
        await apiRequest("/api/v1/attendances/settings", {
          method: "PATCH",
          body: payload,
        });
        await fetchLiveAttendance();
      } else {
        setAttendanceSettings(payload);
      }
      setSettingsOpen(false);
      showToast("Pengaturan jam kerja & lokasi diperbarui.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menyimpan pengaturan.", "error");
    }
  };

  const myColumns: ColumnDef<MockAttendance>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (r) => <span className="font-medium text-slate-900">{formatDate(r.attendance_date)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={r.status} />
          {r.is_early_leave && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              Pulang Cepat
            </span>
          )}
        </div>
      ),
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
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge status={r.location_status} />
          {r.clock_in_distance_m !== null && (
            <span className="text-xs text-slate-500">({r.clock_in_distance_m} m)</span>
          )}
        </div>
      ),
    },
    {
      key: "notes",
      header: "Catatan",
      render: (r) => <span className="text-xs text-slate-600">{r.notes ?? "-"}</span>,
    },
  ];

  const teamColumns: ColumnDef<MockAttendance>[] = [
    {
      key: "employee",
      header: "Nama Pegawai / PKL",
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.employee_name}</p>
          <p className="text-xs text-slate-500">
            {r.role_name} · {r.employment_type}
          </p>
        </div>
      ),
    },
    ...myColumns,
  ];

  const hasClockedIn = Boolean(todayRecord?.clock_in_at);
  const hasClockedOut = Boolean(todayRecord?.clock_out_at);
  const isManualOnlyToday = Boolean(todayRecord && !todayRecord.clock_in_at);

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
                Jam Kerja & Lokasi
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
        <div className="mb-5 flex gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("mine")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              effectiveTab === "mine"
                ? "bg-emerald-900 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <CalendarCheck className="h-4 w-4" />
            Absensi Saya
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("team")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              effectiveTab === "team"
                ? "bg-emerald-900 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Users className="h-4 w-4" />
            Rekap Kehadiran Tim
          </button>
        </div>
      )}

      {effectiveTab === "mine" && (
        <div className="space-y-6">
          {/* Kartu Absen Hari Ini */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">
                    Kehadiran Hari Ini · {formatDate(todayKey)}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">
                    {currentUser?.full_name}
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
                      <StatusBadge status={todayRecord.location_status} />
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
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleClockIn}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <LogIn className="h-4 w-4" />
                        {submitting ? "Memproses..." : "Absen Masuk Sekarang"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleClockOut}
                        className="inline-flex items-center gap-2 rounded-xl bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60"
                      >
                        <LogOut className="h-4 w-4" />
                        {submitting ? "Memproses..." : "Absen Pulang Sekarang"}
                      </button>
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

            {/* Ringkasan Bulan */}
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
                  <p className="text-xs text-sky-800">Izin / Sakit</p>
                  <p className="mt-1 text-2xl font-bold text-sky-950">
                    {mySummary.Izin + mySummary.Sakit}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-600">Total Hari</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{myRecords.length}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Tabel Riwayat Pribadi */}
          <DataTable
            data={myRecords}
            columns={myColumns}
            rowKey={(r) => r.attendance_id}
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
          <DataTable
            data={teamRecords}
            columns={teamColumns}
            rowKey={(r) => r.attendance_id}
            searchPlaceholder="Cari nama atau username pegawai..."
            searchKeys={(r) => `${r.employee_name} ${r.username} ${r.role_name}`}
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
      {manualModalOpen && isManagerOrOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Catat Status Kehadiran</h3>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveManual} className="space-y-4">
              <FormField label="Pegawai / Anak PKL" required>
                <select
                  value={manualUserId}
                  onChange={(e) => setManualUserId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                >
                  {users
                    .filter((u) => u.status === "Aktif")
                    .map((u) => (
                      <option key={u.user_id} value={u.user_id}>
                        {u.full_name} ({u.role_name})
                      </option>
                    ))}
                </select>
              </FormField>

              <div className="grid grid-cols-2 gap-3">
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

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
                >
                  Simpan Status
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pengaturan Jam Kerja & Lokasi */}
      {settingsOpen && isManagerOrOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Pengaturan Jam Kerja & Lokasi</h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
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

              <div className="grid grid-cols-2 gap-3">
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
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Titik Lokasi Kerja (Opsional)
                  </span>
                  <button
                    type="button"
                    onClick={handleUseCurrentCoords}
                    className="text-xs font-medium text-emerald-800 hover:underline"
                  >
                    Ambil Koordinat Saat Ini
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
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

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
                >
                  Simpan Pengaturan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
