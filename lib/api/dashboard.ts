"use client";

import { useMemo } from "react";
import { useAuthSession } from "@/components/providers/AuthSessionProvider";
import { useMyAttendanceQuery } from "./attendance";
import { useCashflowQuery } from "./finance";
import { useEmployeesQuery } from "./hr";
import { useOrdersQuery, useProductsQuery, useSalesDashboardQuery } from "./sales";
import { useStockAlertsQuery } from "./scm";

export function useDashboardData(attendanceMonth: string) {
  const { sessionUser, isAuthLoading, isOwner, isManagerOrOwner, can } = useAuthSession();

  const isAuthenticated = Boolean(sessionUser);
  const canViewSales = isAuthenticated && can("SALES", "view");
  const canCreateSales = isAuthenticated && can("SALES", "create");
  const canViewScm = isAuthenticated && can("SCM", "view");
  const canViewFinance = isAuthenticated && can("FINANCE", "view");
  const canViewHr = isAuthenticated && can("HR", "view");

  const ordersQuery = useOrdersQuery({ limit: 100 }, canViewSales);
  const productsQuery = useProductsQuery({ is_active: true, limit: 100 }, canViewSales);
  const stockAlertsQuery = useStockAlertsQuery(canViewScm);
  const cashflowQuery = useCashflowQuery(canViewFinance);
  const employeesQuery = useEmployeesQuery(canViewHr);
  const salesDashboardQuery = useSalesDashboardQuery(6, isAuthenticated && isOwner);
  const myAttendanceQuery = useMyAttendanceQuery(
    attendanceMonth || undefined,
    isAuthenticated && Boolean(attendanceMonth),
  );

  const metrics = useMemo(() => {
    const orders = ordersQuery.data?.items ?? [];
    const totalOrdersCount = ordersQuery.data?.meta.total ?? orders.length;
    const products = productsQuery.data?.items ?? [];
    const lowStockItems = stockAlertsQuery.data?.items ?? [];
    const lowStockCount = stockAlertsQuery.data?.count ?? lowStockItems.length;
    const cashflow = cashflowQuery.data;
    const employees = employeesQuery.data?.items ?? [];

    const nonCancelledOrders = orders.filter((o) => o.order_status !== "Dibatalkan");
    const totalOrderValue = nonCancelledOrders.reduce(
      (acc, o) => acc + Number(o.total_amount),
      0,
    );
    const activeOrderCount = orders.filter(
      (o) => o.order_status !== "Selesai" && o.order_status !== "Dibatalkan",
    ).length;
    const activeProductionCount = orders.filter((o) =>
      ["DP_Lunas", "Produksi", "Packing", "Karantina", "Siap_Kirim"].includes(o.order_status),
    ).length;
    const shippingCount = orders.filter((o) =>
      ["Siap_Kirim", "Dikirim"].includes(o.order_status),
    ).length;

    const kasMasuk = Number(cashflow?.summary.kas_masuk ?? 0);
    const kasKeluar = Number(cashflow?.summary.kas_keluar ?? 0);
    const labaBersih = Number(cashflow?.summary.laba_rugi_bersih ?? kasMasuk - kasKeluar);
    const totalReceivables = Number(cashflow?.summary.piutang ?? 0);
    const unpaidInvoiceCount = cashflow?.receivables.length ?? 0;

    const activeEmployees = employees.filter((u) => u.status === "Aktif");
    const activeEmployeeCount = activeEmployees.length;
    const pklCount = activeEmployees.filter((u) => u.employment_type === "PKL").length;

    const chartData = (salesDashboardQuery.data?.monthly_series ?? []).map((row) => ({
      month: row.month,
      b2b_omzet: Number(row.b2b_omzet),
      b2c_omzet: Number(row.b2c_omzet),
    }));

    return {
      orders,
      totalOrdersCount,
      products,
      lowStockItems,
      lowStockCount,
      totalOrderValue,
      activeOrderCount,
      activeProductionCount,
      shippingCount,
      kasMasuk,
      kasKeluar,
      labaBersih,
      totalReceivables,
      unpaidInvoiceCount,
      activeEmployeeCount,
      pklCount,
      chartData,
    };
  }, [
    ordersQuery.data,
    productsQuery.data,
    stockAlertsQuery.data,
    cashflowQuery.data,
    employeesQuery.data,
    salesDashboardQuery.data,
  ]);

  const isKpiLoading =
    isAuthLoading ||
    (canViewSales && (ordersQuery.isLoading || productsQuery.isLoading)) ||
    (canViewScm && stockAlertsQuery.isLoading) ||
    (canViewFinance && cashflowQuery.isLoading) ||
    (canViewHr && employeesQuery.isLoading);

  const hasQueryError =
    (canViewSales && (ordersQuery.isError || productsQuery.isError)) ||
    (canViewScm && stockAlertsQuery.isError) ||
    (canViewFinance && cashflowQuery.isError) ||
    (canViewHr && employeesQuery.isError) ||
    (isAuthenticated && isOwner && salesDashboardQuery.isError) ||
    (isAuthenticated && myAttendanceQuery.isError);

  const isRefetching =
    ordersQuery.isFetching ||
    productsQuery.isFetching ||
    stockAlertsQuery.isFetching ||
    cashflowQuery.isFetching ||
    employeesQuery.isFetching ||
    salesDashboardQuery.isFetching ||
    myAttendanceQuery.isFetching;

  const refetchAll = () => {
    if (canViewSales) {
      void ordersQuery.refetch();
      void productsQuery.refetch();
    }
    if (canViewScm) void stockAlertsQuery.refetch();
    if (canViewFinance) void cashflowQuery.refetch();
    if (canViewHr) void employeesQuery.refetch();
    if (isAuthenticated && isOwner) void salesDashboardQuery.refetch();
    if (isAuthenticated) void myAttendanceQuery.refetch();
  };

  return {
    sessionUser,
    isAuthLoading,
    isOwner,
    isManagerOrOwner,
    can,
    permissions: {
      canViewSales,
      canCreateSales,
      canViewScm,
      canViewFinance,
      canViewHr,
    },
    metrics,
    isKpiLoading,
    isChartLoading: isAuthLoading || (isOwner && salesDashboardQuery.isLoading),
    myAttendanceQuery,
    hasQueryError,
    isRefetching,
    refetchAll,
  };
}

