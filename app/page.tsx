"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Factory,
  LogIn,
  LogOut,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppLayout } from "@/components/layouts/AppLayout";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardGridSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { useClockInMutation, useClockOutMutation } from "@/lib/api/attendance";
import { useDashboardData } from "@/lib/api/dashboard";
import { formatDate, formatRupiah } from "@/lib/client/format";
import {
  describeGeolocationError,
  formatDistanceLabel,
  readBrowserLocation,
} from "@/lib/client/geolocation";
import { HttpClientError } from "@/lib/client/http";
import { ATTENDANCE_STATUS_LABEL } from "@/lib/types/domain";
import { getWibDateParts } from "@/modules/attendance/rules";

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

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof HttpClientError) return err.message || fallback;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function DashboardPage() {
  const { showToast } = useToast();
  const [attendanceMonth, setAttendanceMonth] = useState("");
  const [locatingAction, setLocatingAction] = useState<"in" | "out" | null>(null);
  const [showAllLowStock, setShowAllLowStock] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setAttendanceMonth((prev) => prev || getWibDateParts().dateKey.slice(0, 7));
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const {
    sessionUser,
    isOwner,
    isManagerOrOwner,
    permissions,
    metrics,
    isKpiLoading,
    isChartLoading,
    myAttendanceQuery,
    hasQueryError,
    isRefetching,
    refetchAll,
  } = useDashboardData(attendanceMonth);

  const clockInMutation = useClockInMutation();
  const clockOutMutation = useClockOutMutation();

  const roleName = sessionUser?.role_name ?? "Pegawai";
  const isPkl = roleName === "Anak PKL";
  const hideMoney = !permissions.canViewFinance;

  const dashboardDescription = isOwner
    ? "Dasbor Eksekutif UMKM Keloria — performa penjualan Online vs PO Besar, arus kas, piutang, dan laba bersih."
    : isManagerOrOwner
      ? "Ringkasan operasional, keuangan, dan SDM — pesanan aktif, progres produksi, piutang, dan tim aktif."
      : hideMoney
        ? "Ringkasan operasional harian — pesanan aktif, progres produksi & pengiriman, serta stok produk."
        : isPkl
          ? "Ringkasan operasional harian & pantauan tagihan berjalan — pesanan, produksi, stok online, dan absensi."
          : "Ringkasan operasional harian & tagihan berjalan — pesanan, produksi, stok online, dan verifikasi invoice.";

  const myAtt = myAttendanceQuery.data;
  const todayAtt = myAtt?.today ?? null;
  const attSettings = myAtt?.settings;
  const canQuickClockIn = !myAttendanceQuery.isLoading && !todayAtt;
  const canQuickClockOut =
    !myAttendanceQuery.isLoading &&
    Boolean(
      todayAtt &&
        !todayAtt.clock_out_at &&
        (todayAtt.status === "Hadir" || todayAtt.status === "Terlambat"),
    );

  const handleQuickClockIn = async () => {
    setLocatingAction("in");
    try {
      const coords = await readBrowserLocation();
      const row = await clockInMutation.mutateAsync({
        latitude: coords.lat,
        longitude: coords.lng,
      });
      const gpsDesc =
        row.location_status === "Luar_Area"
          ? `Luar Area Kerja${row.clock_in_distance_m !== null ? ` (${formatDistanceLabel(row.clock_in_distance_m)})` : ""}`
          : row.location_status === "GPS_Tidak_Aktif"
            ? describeGeolocationError(coords.errorCode) ?? "GPS Tidak Aktif"
            : null;
      showToast(
        `Absen masuk tercatat (${ATTENDANCE_STATUS_LABEL[row.status]})`,
        row.status === "Terlambat" || row.location_status !== "Di_Area" ? "info" : "success",
        `Pukul ${formatTimeWib(row.clock_in_at)}${gpsDesc ? ` • ${gpsDesc}` : ""}`,
      );
    } catch (err) {
      showToast("Gagal absen masuk", "error", extractErrorMessage(err, "Silakan coba lagi."));
    } finally {
      setLocatingAction(null);
    }
  };

  const handleQuickClockOut = async () => {
    setLocatingAction("out");
    try {
      const coords = await readBrowserLocation();
      const row = await clockOutMutation.mutateAsync({
        latitude: coords.lat,
        longitude: coords.lng,
      });
      const outDist = row.clock_out_distance_m ?? row.clock_in_distance_m;
      const gpsDesc =
        row.location_status === "Luar_Area"
          ? `Luar Area Kerja${outDist !== null ? ` (${formatDistanceLabel(outDist)})` : ""}`
          : row.location_status === "GPS_Tidak_Aktif"
            ? describeGeolocationError(coords.errorCode) ?? "GPS Tidak Aktif"
            : null;
      showToast(
        "Absen pulang tercatat",
        row.location_status !== "Di_Area" ? "info" : "success",
        `Pulang pukul ${formatTimeWib(row.clock_out_at)}${gpsDesc ? ` • ${gpsDesc}` : ""}`,
      );
    } catch (err) {
      showToast("Gagal absen pulang", "error", extractErrorMessage(err, "Silakan coba lagi."));
    } finally {
      setLocatingAction(null);
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title={`Selamat datang, ${sessionUser?.full_name ?? "Pengguna"}`}
        description={dashboardDescription}
        actions={
          permissions.canCreateSales ? (
            <Link
              href="/sales"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
            >
              + Buat Pesanan Baru
            </Link>
          ) : (
            <Link
              href="/absensi"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
            >
              <CalendarCheck className="h-4 w-4" />
              Buka Absensi
            </Link>
          )
        }
      />

      {/* Banner Error Sebagian Data Dasbor */}
      {hasQueryError && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>
              Sebagian data dasbor gagal dimuat dari server. Periksa koneksi lalu coba muat ulang.
            </span>
          </div>
          <LoadingButton
            variant="secondary"
            size="sm"
            loading={isRefetching}
            loadingText="Memuat ulang..."
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={refetchAll}
            className="shrink-0"
          >
            Muat Ulang
          </LoadingButton>
        </div>
      )}

      {/* Banner Alert Stock jika ada produk <= batas minimum */}
      {permissions.canViewScm && metrics.lowStockCount > 0 && (
        <section
          aria-label="Peringatan Stok Online"
          className="mb-6 rounded-xl border border-amber-200/90 bg-white p-4 shadow-xs"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900">Peringatan Stok Online</h2>
                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 tabular-nums">
                    {metrics.lowStockCount} produk
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Produk mencapai atau berada di bawah batas stok minimum.
                </p>
              </div>
            </div>

            <Link
              href="/scm?tab=stock"
              className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-800 sm:w-auto"
            >
              Kelola Stok SCM
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {(showAllLowStock ? metrics.lowStockItems : metrics.lowStockItems.slice(0, 6)).map(
              (p) => {
                const isOutOfStock = p.stock_online <= 0;
                return (
                  <div
                    key={p.product_id}
                    className="flex items-center justify-between gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {p.product_name}
                        {p.variant_size ? (
                          <span className="text-slate-500"> ({p.variant_size})</span>
                        ) : null}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isOutOfStock
                          ? "bg-red-100 text-red-800"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {isOutOfStock
                        ? `Habis (0/${p.min_stock_threshold})`
                        : `${p.stock_online}/${p.min_stock_threshold}`}
                    </span>
                  </div>
                );
              },
            )}
          </div>

          {metrics.lowStockItems.length > 6 && (
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllLowStock((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-950"
              >
                {showAllLowStock ? (
                  <>
                    Tampilkan lebih sedikit
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Lihat semua ({metrics.lowStockItems.length} produk)
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Kartu Pintasan Cepat Absensi Hari Ini (Semua Role) */}
      <div className="mb-6 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
            <CalendarCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-slate-900">Absensi Hari Ini</p>
              {todayAtt ? (
                <StatusBadge status={todayAtt.status} />
              ) : !myAttendanceQuery.isLoading ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  Belum Absen Masuk
                </span>
              ) : null}
            </div>
            {myAttendanceQuery.isLoading || !myAtt ? (
              <Skeleton className="mt-1.5 h-4 w-56" />
            ) : (
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Jam kerja {attSettings?.work_start_time ?? "08:00"}–
                  {attSettings?.work_end_time ?? "17:00"} WIB
                </span>
                {todayAtt?.clock_in_at && (
                  <span className="tabular-nums">• Masuk: {formatTimeWib(todayAtt.clock_in_at)}</span>
                )}
                {todayAtt?.clock_out_at && (
                  <span className="tabular-nums">• Pulang: {formatTimeWib(todayAtt.clock_out_at)}</span>
                )}
                {!todayAtt && <span>• Bulan ini: {myAtt.summary.Hadir} Hadir, {myAtt.summary.Terlambat} Terlambat</span>}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canQuickClockIn && (
            <LoadingButton
              type="button"
              size="sm"
              variant="primary"
              loading={clockInMutation.isPending || locatingAction === "in"}
              loadingText={locatingAction === "in" ? "Mengambil lokasi..." : "Mencatat..."}
              icon={<LogIn className="h-3.5 w-3.5" />}
              onClick={handleQuickClockIn}
            >
              Absen Masuk
            </LoadingButton>
          )}
          {canQuickClockOut && (
            <LoadingButton
              type="button"
              size="sm"
              variant="amber"
              loading={clockOutMutation.isPending || locatingAction === "out"}
              loadingText={locatingAction === "out" ? "Mengambil lokasi..." : "Mencatat..."}
              icon={<LogOut className="h-3.5 w-3.5" />}
              onClick={handleQuickClockOut}
            >
              Absen Pulang
            </LoadingButton>
          )}
          <Link
            href="/absensi"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Rekap Absensi
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Kartu KPI Utama (disesuaikan per Role & Izin) */}
      {isKpiLoading ? (
        <div className="mb-6">
          <CardGridSkeleton count={4} columns={4} />
        </div>
      ) : hideMoney ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Pesanan Aktif</span>
              <ShoppingBag className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.activeOrderCount} Order
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.totalOrdersCount} total pesanan tercatat
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Antrean Produksi &amp; Kirim
              </span>
              <Factory className="h-4 w-4 text-sky-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.activeProductionCount} Order
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.shippingCount} siap kirim / sedang dikirim
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Alert Stok Online</span>
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.lowStockCount} SKU
            </p>
            <p className="mt-1 text-xs text-slate-500">Perlu persiapan stok produk jadi</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Katalog Produk Aktif</span>
              <Package className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.products.length} Produk
            </p>
            <p className="mt-1 text-xs text-slate-500">Tersedia untuk input PO &amp; Online</p>
          </div>
        </div>
      ) : isOwner ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Total Nilai Pesanan</span>
              <ShoppingBag className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {formatRupiah(metrics.totalOrderValue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.totalOrdersCount} pesanan tercatat (non-batal)
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Laba Bersih (Arus Kas)
              </span>
              <TrendingUp className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-900 tabular-nums">
              {formatRupiah(metrics.labaBersih)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Kas masuk {formatRupiah(metrics.kasMasuk)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Piutang Belum Lunas</span>
              <Wallet className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {formatRupiah(metrics.totalReceivables)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.unpaidInvoiceCount} invoice menunggu pelunasan
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Alert Stok Online</span>
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.lowStockCount} SKU
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.activeProductionCount} order sedang di jalur SCM
            </p>
          </div>
        </div>
      ) : isManagerOrOwner ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Total Nilai Pesanan</span>
              <ShoppingBag className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {formatRupiah(metrics.totalOrderValue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.totalOrdersCount} pesanan tercatat
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Antrean Produksi &amp; Kirim
              </span>
              <Factory className="h-4 w-4 text-sky-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.activeProductionCount} Order
            </p>
            <p className="mt-1 text-xs text-slate-500">Sedang diproses di jalur SCM</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Piutang Belum Lunas</span>
              <Wallet className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {formatRupiah(metrics.totalReceivables)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.unpaidInvoiceCount} invoice menunggu pelunasan
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Tim &amp; SDM Aktif</span>
              <Users className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.activeEmployeeCount} Orang
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.pklCount} Anak PKL • {metrics.lowStockCount} alert stok
            </p>
          </div>
        </div>
      ) : (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Pesanan Aktif</span>
              <ShoppingBag className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.activeOrderCount} Order
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.totalOrdersCount} total pesanan tercatat
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Antrean Produksi &amp; Kirim
              </span>
              <Factory className="h-4 w-4 text-sky-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.activeProductionCount} Order
            </p>
            <p className="mt-1 text-xs text-slate-500">Sedang diproses di jalur SCM</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Tagihan Berjalan</span>
              <Wallet className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {formatRupiah(metrics.totalReceivables)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.unpaidInvoiceCount} invoice belum lunas
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Alert Stok Online</span>
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.lowStockCount} SKU
            </p>
            <p className="mt-1 text-xs text-slate-500">Perlu persiapan stok produk jadi</p>
          </div>
        </div>
      )}

      {/* Grafik B2B vs B2C (Owner-only) + Pesanan Terbaru */}
      <div className="grid gap-6 lg:grid-cols-3">
        {isOwner ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <TrendingUp className="h-4 w-4 text-emerald-700" />
                  Perbandingan Omzet B2B vs B2C (6 Bulan Terakhir)
                </h2>
                <p className="text-xs text-slate-500">Khusus Owner — satuan dalam Rupiah</p>
              </div>
              <Link
                href="/sales"
                className="text-xs font-semibold text-emerald-800 hover:underline"
              >
                Lihat Dasbor Penjualan →
              </Link>
            </div>
            {isChartLoading ? (
              <Skeleton className="h-64 w-full sm:h-72" />
            ) : metrics.chartData.length === 0 ? (
              <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 sm:h-72">
                Belum ada transaksi penjualan pada 6 bulan terakhir untuk ditampilkan di grafik.
              </div>
            ) : (
              <div className="h-64 w-full sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => `${Math.round(Number(v) / 1_000_000)}jt`}
                    />
                    <Tooltip
                      formatter={(value) => formatRupiah(Number(value))}
                      contentStyle={{
                        borderRadius: "10px",
                        borderColor: "#e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="b2b_omzet"
                      name="Omzet B2B (PO Besar)"
                      fill="#14532d"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="b2c_omzet"
                      name="Omzet B2C (Online)"
                      fill="#0d9488"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
            <h2 className="text-base font-bold text-slate-900">
              Pintasan Operasional — {roleName}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {hideMoney
                ? "Fokus operasional harian Sales & SCM. Akses data keuangan dan penggajian sedang disembunyikan untuk akun ini."
                : isManagerOrOwner
                  ? "Anda memiliki akses penuh operasional Sales, SCM, Finance (termasuk Laporan Bulanan), SDM, serta rekap absensi tim."
                  : isPkl
                    ? "Anda dapat mencatat pesanan, memproses produksi, dan memantau tagihan (tanpa verifikasi pembayaran)."
                    : "Grafik eksekutif omzet & laba bersih hanya tersedia untuk Owner. Gunakan pintasan di bawah untuk pekerjaan harian Anda."}
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {permissions.canViewSales && (
                <Link
                  href="/sales"
                  className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-emerald-700 hover:bg-emerald-50/40"
                >
                  <p className="text-sm font-semibold text-slate-900">Catat Pesanan</p>
                  <p className="mt-1 text-xs text-slate-500">Input PO B2B atau pesanan ritel B2C</p>
                </Link>
              )}
              {permissions.canViewScm && (
                <Link
                  href="/scm"
                  className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-emerald-700 hover:bg-emerald-50/40"
                >
                  <p className="text-sm font-semibold text-slate-900">Papan Produksi</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Perbarui status produksi &amp; resi kirim
                  </p>
                </Link>
              )}
              {permissions.canViewFinance && (
                <Link
                  href="/finance"
                  className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-emerald-700 hover:bg-emerald-50/40"
                >
                  <p className="text-sm font-semibold text-slate-900">Invoice &amp; Biaya</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {isPkl
                      ? "Pantau daftar invoice & status pembayaran"
                      : "Verifikasi pembayaran & catat pengeluaran"}
                  </p>
                </Link>
              )}
              {permissions.canViewHr && (
                <Link
                  href="/hr"
                  className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-emerald-700 hover:bg-emerald-50/40"
                >
                  <p className="text-sm font-semibold text-slate-900">HR &amp; Pekerja</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Kelola data pegawai tetap &amp; anak PKL
                  </p>
                </Link>
              )}
              <Link
                href="/absensi"
                className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-emerald-700 hover:bg-emerald-50/40"
              >
                <p className="text-sm font-semibold text-slate-900">Absensi Kehadiran</p>
                <p className="mt-1 text-xs text-slate-500">
                  Absen masuk/pulang &amp; rekap kehadiran
                </p>
              </Link>
              <Link
                href="/panduan"
                className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-emerald-700 hover:bg-emerald-50/40"
              >
                <p className="text-sm font-semibold text-slate-900">Panduan 5 Langkah</p>
                <p className="mt-1 text-xs text-slate-500">Cara input PO pertama untuk staf baru</p>
              </Link>
            </div>
          </div>
        )}

        {/* Daftar Pesanan Terbaru */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Pesanan Terbaru</h2>
            {permissions.canViewSales && (
              <Link href="/sales" className="text-xs font-semibold text-emerald-800 hover:underline">
                Semua →
              </Link>
            )}
          </div>
          {!permissions.canViewSales ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Anda tidak memiliki izin melihat daftar pesanan Sales.
            </p>
          ) : isKpiLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : metrics.orders.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Belum ada pesanan tercatat.
            </p>
          ) : (
            <div className="space-y-3">
              {metrics.orders.slice(0, 5).map((order) => (
                <div
                  key={order.order_id}
                  className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{order.order_number}</span>
                    <StatusBadge status={order.order_status} />
                  </div>
                  <p className="mt-1 truncate text-xs font-medium text-slate-700">
                    {order.customer.customer_name}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{formatDate(order.order_date)}</span>
                    {hideMoney ? (
                      <span className="font-semibold text-slate-700">
                        {order.order_channel === "PO_Besar" ? "PO Besar" : "Online"} •{" "}
                        {order._count.items} jenis produk
                      </span>
                    ) : (
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatRupiah(order.total_amount)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
