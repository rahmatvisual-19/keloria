import { AttendanceStatus, Prisma } from "@prisma/client";
import { recordActivityLog } from "@/lib/activity-log";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  evaluateClockInStatus,
  evaluateClockOutEarlyLeave,
  evaluateLocationStatus,
  getWibDateParts,
  parseTimeToMinutes,
} from "./rules";
import {
  ClockAttendanceInput,
  ListMyAttendancesQuery,
  ListTeamAttendancesQuery,
  ManualAttendanceInput,
  UpdateAttendanceSettingsInput,
} from "./schema";

const DEFAULT_SETTING = {
  setting_id: 1,
  work_start_time: "08:00",
  work_end_time: "17:00",
  late_tolerance_minutes: 30,
  early_leave_tolerance_minutes: 30,
  office_lat: null as number | null,
  office_lng: null as number | null,
  radius_meters: 300,
};

function formatDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function serializeSetting(row: {
  setting_id: number;
  work_start_time: string;
  work_end_time: string;
  late_tolerance_minutes: number;
  early_leave_tolerance_minutes: number;
  office_lat: Prisma.Decimal | null;
  office_lng: Prisma.Decimal | null;
  radius_meters: number;
}) {
  return {
    setting_id: row.setting_id,
    work_start_time: row.work_start_time,
    work_end_time: row.work_end_time,
    late_tolerance_minutes: row.late_tolerance_minutes,
    early_leave_tolerance_minutes: row.early_leave_tolerance_minutes,
    office_lat: row.office_lat !== null ? Number(row.office_lat.toString()) : null,
    office_lng: row.office_lng !== null ? Number(row.office_lng.toString()) : null,
    radius_meters: row.radius_meters,
  };
}

function serializeAttendance(row: {
  attendance_id: number;
  user_id: number;
  attendance_date: Date;
  status: AttendanceStatus;
  clock_in_at: Date | null;
  clock_out_at: Date | null;
  clock_in_lat: Prisma.Decimal | null;
  clock_in_lng: Prisma.Decimal | null;
  clock_out_lat: Prisma.Decimal | null;
  clock_out_lng: Prisma.Decimal | null;
  clock_in_distance_m: number | null;
  clock_out_distance_m: number | null;
  location_status: string;
  is_early_leave: boolean;
  notes: string | null;
  recorded_by: number | null;
  employee?: {
    user_id: number;
    full_name: string;
    username: string;
    employment_type: string;
    role: { role_name: string };
  };
  recorder?: { full_name: string } | null;
}) {
  return {
    attendance_id: row.attendance_id,
    user_id: row.user_id,
    attendance_date: formatDateKey(row.attendance_date),
    status: row.status,
    clock_in_at: row.clock_in_at ? row.clock_in_at.toISOString() : null,
    clock_out_at: row.clock_out_at ? row.clock_out_at.toISOString() : null,
    clock_in_lat: row.clock_in_lat !== null ? Number(row.clock_in_lat.toString()) : null,
    clock_in_lng: row.clock_in_lng !== null ? Number(row.clock_in_lng.toString()) : null,
    clock_out_lat: row.clock_out_lat !== null ? Number(row.clock_out_lat.toString()) : null,
    clock_out_lng: row.clock_out_lng !== null ? Number(row.clock_out_lng.toString()) : null,
    clock_in_distance_m: row.clock_in_distance_m,
    clock_out_distance_m: row.clock_out_distance_m,
    location_status: row.location_status,
    is_early_leave: row.is_early_leave,
    notes: row.notes,
    recorded_by: row.recorded_by,
    recorded_by_name: row.recorder?.full_name ?? null,
    ...(row.employee
      ? {
          employee_name: row.employee.full_name,
          username: row.employee.username,
          employment_type: row.employee.employment_type,
          role_name: row.employee.role.role_name,
        }
      : {}),
  };
}

function buildMonthDateRange(month?: string): { gte: Date; lt: Date } | undefined {
  if (!month) return undefined;
  const [yStr, mStr] = month.split("-");
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const gte = new Date(Date.UTC(year, monthIdx, 1));
  const lt = new Date(Date.UTC(year, monthIdx + 1, 1));
  return { gte, lt };
}

async function ensureAttendanceSetting(tx: Prisma.TransactionClient | typeof prisma = prisma) {
  const row = await tx.attendanceSetting.upsert({
    where: { setting_id: 1 },
    update: {},
    create: {
      setting_id: DEFAULT_SETTING.setting_id,
      work_start_time: DEFAULT_SETTING.work_start_time,
      work_end_time: DEFAULT_SETTING.work_end_time,
      late_tolerance_minutes: DEFAULT_SETTING.late_tolerance_minutes,
      early_leave_tolerance_minutes: DEFAULT_SETTING.early_leave_tolerance_minutes,
      radius_meters: DEFAULT_SETTING.radius_meters,
    },
  });
  return serializeSetting(row);
}

export async function getAttendanceSettingsService() {
  return ensureAttendanceSetting();
}

export interface AttendanceActorMeta {
  user_id: number;
  full_name: string;
  role_name: string;
}

export async function updateAttendanceSettingsService(
  input: UpdateAttendanceSettingsInput,
  actor?: AttendanceActorMeta,
) {
  if (parseTimeToMinutes(input.work_end_time) <= parseTimeToMinutes(input.work_start_time)) {
    throw new BadRequestError("Jam pulang harus lebih akhir daripada jam masuk.");
  }

  const hasLat = input.office_lat !== null && input.office_lat !== undefined;
  const hasLng = input.office_lng !== null && input.office_lng !== undefined;
  if (hasLat !== hasLng) {
    throw new BadRequestError("Latitude dan longitude kantor harus diisi berpasangan atau dikosongkan keduanya.");
  }

  const updated = await prisma.attendanceSetting.upsert({
    where: { setting_id: 1 },
    update: {
      work_start_time: input.work_start_time,
      work_end_time: input.work_end_time,
      late_tolerance_minutes: input.late_tolerance_minutes,
      early_leave_tolerance_minutes: input.early_leave_tolerance_minutes,
      office_lat: hasLat ? input.office_lat!.toFixed(7) : null,
      office_lng: hasLng ? input.office_lng!.toFixed(7) : null,
      radius_meters: input.radius_meters,
    },
    create: {
      setting_id: 1,
      work_start_time: input.work_start_time,
      work_end_time: input.work_end_time,
      late_tolerance_minutes: input.late_tolerance_minutes,
      early_leave_tolerance_minutes: input.early_leave_tolerance_minutes,
      office_lat: hasLat ? input.office_lat!.toFixed(7) : null,
      office_lng: hasLng ? input.office_lng!.toFixed(7) : null,
      radius_meters: input.radius_meters,
    },
  });

  if (actor) {
    await recordActivityLog({
      userId: actor.user_id,
      actorName: actor.full_name,
      actorRole: actor.role_name,
      moduleCode: "ATTENDANCE",
      action: "UPDATE",
      entityRef: "SETTINGS",
      description: `Memperbarui jam kerja (${input.work_start_time}-${input.work_end_time} WIB) & radius ${input.radius_meters} m.`,
    });
  }

  return serializeSetting(updated);
}

export async function clockInService(
  userId: number,
  input: ClockAttendanceInput,
  actor?: AttendanceActorMeta,
) {
  const now = new Date();
  const wib = getWibDateParts(now);

  return prisma.$transaction(async (tx) => {
    const setting = await ensureAttendanceSetting(tx);

    const existing = await tx.attendance.findUnique({
      where: {
        user_id_attendance_date: {
          user_id: userId,
          attendance_date: wib.attendanceDate,
        },
      },
    });

    if (existing) {
      if (existing.clock_in_at) {
        throw new ConflictError("Anda sudah melakukan absen masuk hari ini.");
      }
      throw new ConflictError(
        `Kehadiran hari ini sudah tercatat dengan status '${existing.status}'.`,
      );
    }

    const status = evaluateClockInStatus(
      now,
      setting.work_start_time,
      setting.late_tolerance_minutes,
    );

    const loc = evaluateLocationStatus({
      lat: input.latitude,
      lng: input.longitude,
      officeLat: setting.office_lat,
      officeLng: setting.office_lng,
      radiusMeters: setting.radius_meters,
    });

    const created = await tx.attendance.create({
      data: {
        user_id: userId,
        attendance_date: wib.attendanceDate,
        status,
        clock_in_at: now,
        clock_in_lat:
          input.latitude !== null && input.latitude !== undefined
            ? input.latitude.toFixed(7)
            : null,
        clock_in_lng:
          input.longitude !== null && input.longitude !== undefined
            ? input.longitude.toFixed(7)
            : null,
        clock_in_distance_m: loc.distanceMeters,
        location_status: loc.locationStatus,
        notes: input.notes ?? null,
      },
    });

    if (actor) {
      await recordActivityLog(
        {
          userId: actor.user_id,
          actorName: actor.full_name,
          actorRole: actor.role_name,
          moduleCode: "ATTENDANCE",
          action: "CREATE",
          entityRef: `ABS-${wib.dateKey}`,
          description: `Absen masuk (${status}) pada ${wib.dateKey}.`,
        },
        tx,
      );
    }

    return serializeAttendance(created);
  });
}

export async function clockOutService(
  userId: number,
  input: ClockAttendanceInput,
  actor?: AttendanceActorMeta,
) {
  const now = new Date();
  const wib = getWibDateParts(now);

  return prisma.$transaction(async (tx) => {
    const setting = await ensureAttendanceSetting(tx);

    const existing = await tx.attendance.findUnique({
      where: {
        user_id_attendance_date: {
          user_id: userId,
          attendance_date: wib.attendanceDate,
        },
      },
    });

    if (!existing || !existing.clock_in_at) {
      throw new BadRequestError("Anda belum melakukan absen masuk hari ini.");
    }

    if (existing.clock_out_at) {
      throw new ConflictError("Anda sudah melakukan absen pulang hari ini.");
    }

    const isEarlyLeave = evaluateClockOutEarlyLeave(
      now,
      setting.work_end_time,
      setting.early_leave_tolerance_minutes,
    );

    const loc = evaluateLocationStatus({
      lat: input.latitude,
      lng: input.longitude,
      officeLat: setting.office_lat,
      officeLng: setting.office_lng,
      radiusMeters: setting.radius_meters,
    });

    const nextLocationStatus =
      loc.locationStatus === "Luar_Area"
        ? "Luar_Area"
        : existing.location_status === "GPS_Tidak_Aktif" && loc.locationStatus === "Di_Area"
          ? "Di_Area"
          : existing.location_status;

    const mergedNotes = input.notes
      ? existing.notes
        ? `${existing.notes} | Pulang: ${input.notes}`
        : input.notes
      : existing.notes;

    const updated = await tx.attendance.update({
      where: { attendance_id: existing.attendance_id },
      data: {
        clock_out_at: now,
        clock_out_lat:
          input.latitude !== null && input.latitude !== undefined
            ? input.latitude.toFixed(7)
            : null,
        clock_out_lng:
          input.longitude !== null && input.longitude !== undefined
            ? input.longitude.toFixed(7)
            : null,
        clock_out_distance_m: loc.distanceMeters,
        location_status: nextLocationStatus,
        is_early_leave: isEarlyLeave,
        notes: mergedNotes,
      },
    });

    if (actor) {
      await recordActivityLog(
        {
          userId: actor.user_id,
          actorName: actor.full_name,
          actorRole: actor.role_name,
          moduleCode: "ATTENDANCE",
          action: "UPDATE",
          entityRef: `ABS-${wib.dateKey}`,
          description: `Absen pulang pada ${wib.dateKey}${isEarlyLeave ? " (Pulang Cepat)" : ""}.`,
        },
        tx,
      );
    }

    return serializeAttendance(updated);
  });
}

export async function getMyAttendancesService(userId: number, query: ListMyAttendancesQuery) {
  const wibToday = getWibDateParts();
  const monthRange = buildMonthDateRange(query.month);
  const where: Prisma.AttendanceWhereInput = {
    user_id: userId,
    ...(monthRange ? { attendance_date: monthRange } : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [setting, todayRow, rows, total, statusCounts] = await Promise.all([
    ensureAttendanceSetting(),
    prisma.attendance.findUnique({
      where: {
        user_id_attendance_date: {
          user_id: userId,
          attendance_date: wibToday.attendanceDate,
        },
      },
    }),
    prisma.attendance.findMany({
      where,
      orderBy: [{ attendance_date: "desc" }, { attendance_id: "desc" }],
      skip,
      take: query.limit,
    }),
    prisma.attendance.count({ where }),
    prisma.attendance.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
    }),
  ]);

  const summary = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
  for (const row of statusCounts) {
    summary[row.status] = row._count._all;
  }

  return {
    settings: setting,
    today: todayRow ? serializeAttendance(todayRow) : null,
    items: rows.map(serializeAttendance),
    summary,
    total,
    page: query.page,
    limit: query.limit,
  };
}

export async function listTeamAttendancesService(query: ListTeamAttendancesQuery) {
  const monthRange = buildMonthDateRange(query.month);
  const exactDate = query.date ? new Date(`${query.date}T00:00:00.000Z`) : undefined;

  const where: Prisma.AttendanceWhereInput = {
    ...(query.user_id ? { user_id: query.user_id } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(exactDate
      ? { attendance_date: exactDate }
      : monthRange
        ? { attendance_date: monthRange }
        : {}),
    ...(query.search
      ? {
          employee: {
            OR: [
              { full_name: { contains: query.search, mode: "insensitive" } },
              { username: { contains: query.search, mode: "insensitive" } },
            ],
          },
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [setting, rows, total, statusCounts] = await Promise.all([
    ensureAttendanceSetting(),
    prisma.attendance.findMany({
      where,
      include: {
        employee: {
          select: {
            user_id: true,
            full_name: true,
            username: true,
            employment_type: true,
            role: { select: { role_name: true } },
          },
        },
        recorder: { select: { full_name: true } },
      },
      orderBy: [{ attendance_date: "desc" }, { attendance_id: "desc" }],
      skip,
      take: query.limit,
    }),
    prisma.attendance.count({ where }),
    prisma.attendance.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
    }),
  ]);

  const summary = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
  for (const row of statusCounts) {
    summary[row.status] = row._count._all;
  }

  return {
    settings: setting,
    items: rows.map(serializeAttendance),
    summary,
    total,
    page: query.page,
    limit: query.limit,
  };
}

export async function recordManualAttendanceService(
  input: ManualAttendanceInput,
  actorUserId: number,
  actor?: AttendanceActorMeta,
) {
  const targetUser = await prisma.user.findUnique({
    where: { user_id: input.user_id },
    select: { user_id: true, full_name: true, status: true },
  });
  if (!targetUser) {
    throw new NotFoundError("Pegawai tidak ditemukan.");
  }

  const wibToday = getWibDateParts();
  const targetDate = input.attendance_date
    ? new Date(`${input.attendance_date}T00:00:00.000Z`)
    : wibToday.attendanceDate;
  const dateKey = formatDateKey(targetDate);

  const saved = await prisma.$transaction(async (tx) => {
    const upserted = await tx.attendance.upsert({
      where: {
        user_id_attendance_date: {
          user_id: input.user_id,
          attendance_date: targetDate,
        },
      },
      update: {
        status: input.status,
        notes: input.notes ?? null,
        recorded_by: actorUserId,
      },
      create: {
        user_id: input.user_id,
        attendance_date: targetDate,
        status: input.status,
        notes: input.notes ?? null,
        recorded_by: actorUserId,
        location_status: "GPS_Tidak_Aktif",
      },
      include: {
        employee: {
          select: {
            user_id: true,
            full_name: true,
            username: true,
            employment_type: true,
            role: { select: { role_name: true } },
          },
        },
        recorder: { select: { full_name: true } },
      },
    });

    if (actor) {
      await recordActivityLog(
        {
          userId: actor.user_id,
          actorName: actor.full_name,
          actorRole: actor.role_name,
          moduleCode: "ATTENDANCE",
          action: "UPDATE",
          entityRef: `ABS-${dateKey}`,
          description: `Mencatat status ${input.status} untuk ${targetUser.full_name} (${dateKey}).`,
        },
        tx,
      );
    }

    return upserted;
  });

  return serializeAttendance(saved);
}

