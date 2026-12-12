"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Eye, Lock, Pencil, Plus, ShieldAlert } from "lucide-react";
import { AppLayout } from "@/components/layouts/AppLayout";
import { useAuthSession } from "@/components/providers/AuthSessionProvider";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { EmployeeFormModal, EmployeeFormValues } from "@/components/ui/EmployeeFormModal";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardGridSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import {
  ApiEmployeeRow,
  ApiPayrollRow,
  useCreateEmployeeMutation,
  useCreatePayrollMutation,
  useEmployeesQuery,
  usePayrollsQuery,
  useUpdateEmployeeMutation,
} from "@/lib/api/hr";
import { formatDate, formatRupiah } from "@/lib/client/format";
import { subtractMoney, toDecimalString } from "@/lib/money";
import { PayrollType } from "@/lib/types/domain";

type HrTab = "employees" | "payroll";

function formatPayrollTypeLabel(raw: ApiPayrollRow["payment_type"]): string {
  return raw.replaceAll("_", " ");
}

function getTodayWib(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function HrPage() {
  const { isOwner, can, isAuthLoading } = useAuthSession();
  const { showToast } = useToast();

  const canViewHr = can("HR", "view");
  const employeesQuery = useEmployeesQuery(canViewHr);
  const payrollsQuery = usePayrollsQuery(undefined, isOwner && canViewHr);

  const createEmployeeMutation = useCreateEmployeeMutation();
  const updateEmployeeMutation = useUpdateEmployeeMutation();
  const createPayrollMutation = useCreatePayrollMutation();

  const employees = useMemo(
    () => employeesQuery.data?.items ?? [],
    [employeesQuery.data],
  );
  const payrolls = useMemo(
    () => payrollsQuery.data?.items ?? [],
    [payrollsQuery.data],
  );

  const [activeTab, setActiveTab] = useState<HrTab>("employees");
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<ApiEmployeeRow | null>(null);
  const [detailPayroll, setDetailPayroll] = useState<ApiPayrollRow | null>(null);

  // Form Payroll (Owner-only)
  const [selectedEmpId, setSelectedEmpId] = useState<string>("");
  const [paymentDate, setPaymentDate] = useState<string>("");
  const [payType, setPayType] = useState<PayrollType>("Gaji Bulanan");
  const [gross, setGross] = useState<string>("0");
  const [kasbon, setKasbon] = useState<string>("0");
  const [periodLabel, setPeriodLabel] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  useEffect(() => {
    const id = window.setTimeout(() => {
      const now = new Date();
      setPaymentDate((prev) => prev || getTodayWib());
      setPeriodLabel(
        (prev) =>
          prev ||
          now.toLocaleDateString("id-ID", {
            timeZone: "Asia/Jakarta",
            month: "short",
            year: "numeric",
          }),
      );
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // Filter Riwayat Penggajian
  const [filterEmpId, setFilterEmpId] = useState<string>("ALL");
  const [filterPeriod, setFilterPeriod] = useState<string>("ALL");

  const activeEmpId = selectedEmpId || (employees[0] ? String(employees[0].user_id) : "");

  const netPreview = useMemo(() => {
    const g = Number(gross) || 0;
    const k = Number(kasbon) || 0;
    return subtractMoney(toDecimalString(Math.max(0, g)), toDecimalString(Math.max(0, k)));
  }, [gross, kasbon]);

  const uniquePeriods = useMemo(
    () =>
      Array.from(
        new Set(
          payrolls
            .map((p) => p.period_label)
            .filter((label): label is string => Boolean(label && label.trim())),
        ),
      ),
    [payrolls],
  );

  const filteredPayrolls = useMemo(() => {
    return payrolls.filter((p) => {
      if (filterEmpId !== "ALL" && String(p.user_id) !== filterEmpId) return false;
      if (filterPeriod !== "ALL" && (p.period_label ?? "") !== filterPeriod) return false;
      return true;
    });
  }, [payrolls, filterEmpId, filterPeriod]);

  const payrollTotals = useMemo(() => {
    return filteredPayrolls.reduce(
      (acc, p) => ({
        gross: acc.gross + Number(p.gross_amount),
        kasbon: acc.kasbon + Number(p.kasbon_deduction),
        net: acc.net + Number(p.net_amount),
      }),
      { gross: 0, kasbon: 0, net: 0 },
    );
  }, [filteredPayrolls]);

  if (!isAuthLoading && !canViewHr) {
    return (
      <AppLayout>
        <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-slate-200 bg-white px-8 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Akses Ditolak (403)</h1>
          <p className="mt-2 text-sm text-slate-600">
            Modul Human Resources tidak tersedia untuk role Pegawai maupun Anak PKL.
          </p>
        </div>
      </AppLayout>
    );
  }

  const handleSaveEmployee = async (values: EmployeeFormValues) => {
    try {
      if (modalMode === "create") {
        const assignedRole = isOwner
          ? values.role_name
          : values.role_name === "Anak PKL"
            ? "Anak PKL"
            : "Pegawai";
        await createEmployeeMutation.mutateAsync({
          role_name: assignedRole,
          full_name: values.full_name,
          phone: values.phone || null,
          employment_type: values.employment_type,
          pay_scheme: values.pay_scheme,
          start_date: values.start_date || null,
          end_date: values.end_date || null,
          username: values.username,
          password: values.password,
          ...(isOwner ? { base_salary: toDecimalString(values.base_salary) } : {}),
        });
        showToast(
          `Pegawai ${values.full_name} berhasil ditambahkan`,
          "success",
          `Role: ${assignedRole}`,
        );
      } else if (modalMode === "edit" && editingEmployee) {
        await updateEmployeeMutation.mutateAsync({
          userId: editingEmployee.user_id,
          payload: {
            full_name: values.full_name,
            phone: values.phone || null,
            employment_type: values.employment_type,
            pay_scheme: values.pay_scheme,
            start_date: values.start_date || null,
            end_date: values.end_date || null,
          },
        });
        showToast(`Data pekerja ${values.full_name} berhasil diperbarui`);
      }
      setModalMode(null);
      setEditingEmployee(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyimpan data pekerja.",
        "error",
      );
    }
  };

  const handleSavePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEmpId) {
      showToast("Pilih pekerja terlebih dahulu.", "error");
      return;
    }
    if (Number(gross) <= 0) {
      showToast("Nominal bruto harus lebih dari 0.", "error");
      return;
    }
    if (Number(kasbon) > Number(gross)) {
      showToast("Potongan kasbon tidak boleh melebihi bruto.", "error");
      return;
    }

    try {
      await createPayrollMutation.mutateAsync({
        user_id: Number(activeEmpId),
        payment_date: paymentDate || getTodayWib(),
        payment_type: payType,
        gross_amount: toDecimalString(Number(gross) || 0),
        kasbon_deduction: toDecimalString(Number(kasbon) || 0),
        period_label: periodLabel.trim() || null,
        notes: notes.trim() || null,
      });
      setNotes("");
      showToast(
        "Data penggajian berhasil disimpan",
        "success",
        `Net dibayarkan: ${formatRupiah(netPreview)}`,
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyimpan data penggajian.",
        "error",
      );
    }
  };

  const employeeColumns: ColumnDef<ApiEmployeeRow>[] = [
    {
      key: "name",
      header: "Nama Pekerja",
      render: (u) => (
        <div>
          <p className="font-semibold text-slate-900">{u.full_name}</p>
          <p className="text-xs text-slate-500">{u.phone ?? "-"}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (u) => <StatusBadge status={u.role_name} />,
    },
    {
      key: "emp_type",
      header: "Status & Skema",
      render: (u) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{u.employment_type}</p>
          <p className="text-slate-500">{u.pay_scheme}</p>
        </div>
      ),
    },
    {
      key: "tenure",
      header: "Masa Kerja",
      render: (u) => (
        <div className="text-xs text-slate-700">
          <p>Mulai: {u.start_date ? formatDate(u.start_date) : "-"}</p>
          {u.end_date && <p className="text-slate-500">Selesai: {formatDate(u.end_date)}</p>}
        </div>
      ),
    },
    {
      key: "salary",
      header: "Gaji Pokok",
      align: "right",
      render: (u) =>
        isOwner && u.base_salary !== undefined ? (
          <span className="font-semibold text-slate-900">{formatRupiah(u.base_salary)}</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
            <Lock className="h-3 w-3" />
            Disembunyikan
          </span>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => <StatusBadge status={u.status} />,
    },
    {
      key: "action",
      header: "Aksi",
      align: "center",
      render: (u) =>
        can("HR", "edit") ? (
          <ActionMenu
            ariaLabel={`Aksi untuk ${u.full_name}`}
            items={[
              {
                label: "Edit Data Pekerja",
                icon: <Pencil className="h-3.5 w-3.5" />,
                onClick: () => {
                  setEditingEmployee(u);
                  setModalMode("edit");
                },
              },
            ]}
          />
        ) : (
          <span className="text-xs text-slate-400">-</span>
        ),
    },
  ];

  const payrollColumns: ColumnDef<ApiPayrollRow>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (p) => <span className="text-xs">{formatDate(p.payment_date)}</span>,
    },
    {
      key: "emp",
      header: "Pekerja & Periode",
      render: (p) => (
        <div>
          <p className="font-semibold text-slate-900">{p.employee.full_name}</p>
          <p className="text-xs text-slate-500">{p.period_label ?? "-"}</p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Jenis",
      render: (p) => {
        const label = formatPayrollTypeLabel(p.payment_type);
        return <StatusBadge status={label} label={label} />;
      },
    },
    {
      key: "gross",
      header: "Bruto",
      align: "right",
      render: (p) => (
        <span className="whitespace-nowrap tabular-nums">{formatRupiah(p.gross_amount)}</span>
      ),
    },
    {
      key: "kasbon",
      header: "Potongan Kasbon",
      align: "right",
      render: (p) => (
        <span className="whitespace-nowrap text-red-700 tabular-nums">
          {formatRupiah(p.kasbon_deduction)}
        </span>
      ),
    },
    {
      key: "net",
      header: "Net Diterima",
      align: "right",
      render: (p) => (
        <span className="font-bold whitespace-nowrap text-emerald-900 tabular-nums">
          {formatRupiah(p.net_amount)}
        </span>
      ),
    },
    {
      key: "detail",
      header: "Detail",
      align: "center",
      render: (p) => (
        <button
          type="button"
          onClick={() => setDetailPayroll(p)}
          aria-label={`Lihat detail penggajian ${p.employee.full_name}`}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <Eye className="h-3.5 w-3.5" />
          Lihat Detail
        </button>
      ),
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="Human Resources (HR)"
        description="Kelola data pegawai tetap & anak PKL, masa kerja, skema gaji pokok, penggajian bulanan/mingguan, serta kasbon."
        actions={
          can("HR", "create") ? (
            <button
              type="button"
              onClick={() => {
                setEditingEmployee(null);
                setModalMode("create");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" />
              {isOwner ? "Tambah Pegawai / Pengguna" : "Tambah Pegawai / PKL"}
            </button>
          ) : null
        }
      />

      <Tabs
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: "employees", label: "Data Pegawai & PKL" },
          { id: "payroll", label: "Penggajian & Kasbon" },
        ]}
      />

      {activeTab === "employees" && (
        <DataTable
          data={employees}
          columns={employeeColumns}
          rowKey={(u) => u.user_id}
          searchPlaceholder="Cari nama pekerja..."
          searchKeys={(u) => `${u.full_name} ${u.role_name} ${u.employment_type}`}
          loading={employeesQuery.isLoading}
          error={
            employeesQuery.isError ? "Gagal memuat daftar pegawai dari server." : null
          }
          onRetry={() => void employeesQuery.refetch()}
          retrying={employeesQuery.isFetching}
          emptyTitle="Belum ada data pekerja"
        />
      )}

      {activeTab === "payroll" &&
        (isOwner ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <h2 className="text-base font-bold text-slate-900">Input Penggajian / Kasbon</h2>
              <form onSubmit={handleSavePayroll} className="mt-4 space-y-3.5">
                <FormField label="Pekerja" required>
                  <select
                    value={activeEmpId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedEmpId(val);
                      const found = employees.find((u) => String(u.user_id) === val);
                      if (found && found.base_salary !== undefined) {
                        setGross(String(Number(found.base_salary)));
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {employees.map((u) => (
                      <option key={u.user_id} value={String(u.user_id)}>
                        {u.full_name} ({u.role_name})
                      </option>
                    ))}
                  </select>
                </FormField>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField label="Jenis Pembayaran" required>
                    <select
                      value={payType}
                      onChange={(e) => setPayType(e.target.value as PayrollType)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="Gaji Bulanan">Gaji Bulanan</option>
                      <option value="Upah Mingguan">Upah Mingguan</option>
                      <option value="Kasbon">Kasbon</option>
                    </select>
                  </FormField>

                  <FormField label="Tanggal Pembayaran" required>
                    <input
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      required
                    />
                  </FormField>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField label="Bruto (Rp)" required>
                    <input
                      type="number"
                      min={0}
                      value={gross}
                      onChange={(e) => setGross(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                  </FormField>
                  <FormField label="Potongan Kasbon">
                    <input
                      type="number"
                      min={0}
                      value={kasbon}
                      onChange={(e) => setKasbon(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                  </FormField>
                </div>

                <FormField label="Label Periode">
                  <input
                    type="text"
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    placeholder="Contoh: Nov 2026"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </FormField>

                <FormField label="Catatan">
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Opsional"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </FormField>

                <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-3 text-sm">
                  <div className="flex justify-between font-bold text-emerald-950">
                    <span>Net Dibayarkan</span>
                    <span className="tabular-nums">{formatRupiah(netPreview)}</span>
                  </div>
                </div>

                <LoadingButton
                  type="submit"
                  variant="primary"
                  loading={createPayrollMutation.isPending}
                  loadingText="Menyimpan..."
                  className="w-full py-2.5"
                >
                  Simpan Penggajian
                </LoadingButton>
              </form>
            </div>

            <div className="min-w-0 space-y-4 lg:col-span-2">
              {payrollsQuery.isLoading ? (
                <CardGridSkeleton count={3} columns={3} />
              ) : (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-semibold text-slate-500">Total Bruto</p>
                    <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                      {formatRupiah(payrollTotals.gross)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Total Potongan Kasbon
                    </p>
                    <p className="mt-1 text-lg font-bold text-red-700 tabular-nums">
                      {formatRupiah(payrollTotals.kasbon)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <p className="text-[11px] font-semibold text-emerald-900">
                      Total Net Dibayarkan
                    </p>
                    <p className="mt-1 text-lg font-bold text-emerald-950 tabular-nums">
                      {formatRupiah(payrollTotals.net)}
                    </p>
                  </div>
                </div>
              )}

              <DataTable
                data={filteredPayrolls}
                columns={payrollColumns}
                rowKey={(p) => p.payroll_id}
                searchPlaceholder="Cari nama pekerja atau periode..."
                searchKeys={(p) =>
                  `${p.employee.full_name} ${p.period_label ?? ""} ${formatPayrollTypeLabel(p.payment_type)}`
                }
                loading={payrollsQuery.isLoading}
                error={
                  payrollsQuery.isError ? "Gagal memuat riwayat penggajian dari server." : null
                }
                onRetry={() => void payrollsQuery.refetch()}
                retrying={payrollsQuery.isFetching}
                emptyTitle="Belum ada catatan penggajian"
                filters={
                  <>
                    <select
                      value={filterEmpId}
                      onChange={(e) => setFilterEmpId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                    >
                      <option value="ALL">Semua Pekerja</option>
                      {employees.map((u) => (
                        <option key={u.user_id} value={String(u.user_id)}>
                          {u.full_name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={filterPeriod}
                      onChange={(e) => setFilterPeriod(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                    >
                      <option value="ALL">Semua Periode</option>
                      {uniquePeriods.map((per) => (
                        <option key={per} value={per}>
                          {per}
                        </option>
                      ))}
                    </select>
                  </>
                }
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-12 text-center">
            <Lock className="h-8 w-8 text-slate-400" />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              Akses Khusus Owner (403)
            </h3>
            <p className="mt-1 max-w-md text-sm text-slate-600">
              Fitur penggajian dan kasbon hanya dapat diakses oleh Owner.
            </p>
          </div>
        ))}

      <EmployeeFormModal
        open={modalMode !== null}
        mode={modalMode ?? "create"}
        isOwner={isOwner}
        canManageSalary={isOwner}
        loading={createEmployeeMutation.isPending || updateEmployeeMutation.isPending}
        initialUser={editingEmployee}
        existingUsernames={employees.map((u) => u.username)}
        onSubmit={handleSaveEmployee}
        onClose={() => {
          setModalMode(null);
          setEditingEmployee(null);
        }}
      />

      <Modal
        open={detailPayroll !== null}
        onClose={() => setDetailPayroll(null)}
        size="md"
        title={
          detailPayroll ? (
            <div className="flex flex-wrap items-center gap-2">
              <span>Detail Transaksi Penggajian</span>
              <StatusBadge
                status={formatPayrollTypeLabel(detailPayroll.payment_type)}
                label={formatPayrollTypeLabel(detailPayroll.payment_type)}
              />
            </div>
          ) : (
            "Detail Transaksi Penggajian"
          )
        }
        subtitle={
          detailPayroll
            ? `Tanggal Bayar: ${formatDate(detailPayroll.payment_date)}${
                detailPayroll.recorder ? ` • Dicatat oleh ${detailPayroll.recorder.full_name}` : ""
              }`
            : undefined
        }
        footer={
          <LoadingButton
            variant="primary"
            size="sm"
            onClick={() => setDetailPayroll(null)}
            className="w-full sm:w-auto"
          >
            Tutup
          </LoadingButton>
        }
      >
        {detailPayroll && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-2">
              <div>
                <p className="text-slate-500">Nama Pegawai</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {detailPayroll.employee.full_name}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Periode</p>
                <p className="mt-0.5 text-sm font-medium text-slate-800">
                  {detailPayroll.period_label ?? "-"}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Tanggal Pembayaran</p>
                <p className="mt-0.5 font-medium text-slate-800 tabular-nums">
                  {formatDate(detailPayroll.payment_date)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Jenis Pembayaran</p>
                <p className="mt-0.5 font-medium text-slate-800">
                  {formatPayrollTypeLabel(detailPayroll.payment_type)}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2 text-slate-600">
                <span>Gaji Kotor (Bruto)</span>
                <span className="font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                  {formatRupiah(detailPayroll.gross_amount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-slate-600">
                <span>Potongan Kasbon</span>
                <span className="font-semibold whitespace-nowrap text-red-700 tabular-nums">
                  -{formatRupiah(detailPayroll.kasbon_deduction)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-sm font-bold text-emerald-900">
                <span>Gaji Bersih (Net Diterima)</span>
                <span className="whitespace-nowrap tabular-nums">
                  {formatRupiah(detailPayroll.net_amount)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="font-semibold text-slate-700">Catatan</p>
              <p className="mt-1 break-words whitespace-pre-wrap text-slate-800">
                {detailPayroll.notes?.trim() ? detailPayroll.notes : "-"}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </AppLayout>
  );
}
