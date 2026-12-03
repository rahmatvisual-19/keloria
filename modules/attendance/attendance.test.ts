import { describe, expect, it } from "vitest";
import {
  calculateDistanceMeters,
  evaluateClockInStatus,
  evaluateClockOutEarlyLeave,
  evaluateLocationStatus,
  getWibDateParts,
} from "./rules";
import { clockAttendanceSchema, updateAttendanceSettingsSchema } from "./schema";

describe("Aturan Bisnis Modul Absensi (modules/attendance/rules.ts)", () => {
  it("menghitung tanggal WIB dengan benar melewati batas tengah malam UTC", () => {
    // 2026-12-03 20:30:00 UTC = 2026-12-04 03:30:00 WIB
    const utcDate = new Date("2026-12-03T20:30:00.000Z");
    const wib = getWibDateParts(utcDate);

    expect(wib.dateKey).toBe("2026-12-04");
    expect(wib.hours).toBe(3);
    expect(wib.minutes).toBe(30);
  });

  it("menerapkan toleransi kedatangan 30 menit (08:00 + 30 menit -> hingga 08:30 masih Hadir)", () => {
    // 08:15 WIB = 01:15 UTC -> Hadir
    expect(evaluateClockInStatus(new Date("2026-12-04T01:15:00.000Z"), "08:00", 30)).toBe("Hadir");
    // 08:30:45 WIB = 01:30:45 UTC -> masih dalam menit ke-30 -> Hadir
    expect(evaluateClockInStatus(new Date("2026-12-04T01:30:45.000Z"), "08:00", 30)).toBe("Hadir");
    // 08:31:00 WIB = 01:31:00 UTC -> lewat toleransi 30 menit -> Terlambat
    expect(evaluateClockInStatus(new Date("2026-12-04T01:31:00.000Z"), "08:00", 30)).toBe(
      "Terlambat",
    );
  });

  it("menerapkan toleransi pulang 30 menit sebelum jam pulang (17:00 - 30 menit = 16:30)", () => {
    // 16:29 WIB = 09:29 UTC -> Pulang cepat
    expect(evaluateClockOutEarlyLeave(new Date("2026-12-04T09:29:00.000Z"), "17:00", 30)).toBe(
      true,
    );
    // 16:30 WIB = 09:30 UTC -> Normal
    expect(evaluateClockOutEarlyLeave(new Date("2026-12-04T09:30:00.000Z"), "17:00", 30)).toBe(
      false,
    );
    // 17:05 WIB = 10:05 UTC -> Normal
    expect(evaluateClockOutEarlyLeave(new Date("2026-12-04T10:05:00.000Z"), "17:00", 30)).toBe(
      false,
    );
  });

  it("mengevaluasi GPS secara non-blocking untuk Di_Area, Luar_Area, dan GPS_Tidak_Aktif", () => {
    // GPS mati / ditolak
    expect(
      evaluateLocationStatus({
        lat: null,
        lng: null,
        officeLat: -6.2,
        officeLng: 106.8,
        radiusMeters: 300,
      }),
    ).toEqual({ distanceMeters: null, locationStatus: "GPS_Tidak_Aktif" });

    // Titik kantor belum diset -> tetap Di_Area
    expect(
      evaluateLocationStatus({
        lat: -6.2,
        lng: 106.8,
        officeLat: null,
        officeLng: null,
        radiusMeters: 300,
      }),
    ).toEqual({ distanceMeters: null, locationStatus: "Di_Area" });

    // Jarak dekat (sekitar ~111 meter) dengan radius 300 m -> Di_Area
    const dist = calculateDistanceMeters(-6.2, 106.8, -6.201, 106.8);
    expect(dist).toBeGreaterThan(90);
    expect(dist).toBeLessThan(130);

    expect(
      evaluateLocationStatus({
        lat: -6.201,
        lng: 106.8,
        officeLat: -6.2,
        officeLng: 106.8,
        radiusMeters: 300,
      }).locationStatus,
    ).toBe("Di_Area");

    // Jarak jauh (~1.1 km) dengan radius 300 m -> Luar_Area
    expect(
      evaluateLocationStatus({
        lat: -6.21,
        lng: 106.8,
        officeLat: -6.2,
        officeLng: 106.8,
        radiusMeters: 300,
      }).locationStatus,
    ).toBe("Luar_Area");
  });

  it("memvalidasi payload absen dan pengaturan jam kerja via Zod", () => {
    expect(clockAttendanceSchema.parse({ latitude: -6.2, longitude: 106.8 }).latitude).toBe(-6.2);
    expect(clockAttendanceSchema.parse({}).notes).toBeUndefined();

    const validSetting = updateAttendanceSettingsSchema.parse({
      work_start_time: "08:00",
      work_end_time: "17:00",
      late_tolerance_minutes: 30,
      early_leave_tolerance_minutes: 30,
      radius_meters: 300,
    });
    expect(validSetting.late_tolerance_minutes).toBe(30);

    expect(() =>
      updateAttendanceSettingsSchema.parse({
        work_start_time: "8:00",
        work_end_time: "17:00",
        late_tolerance_minutes: 30,
        early_leave_tolerance_minutes: 30,
        radius_meters: 300,
      }),
    ).toThrow();
  });
});

