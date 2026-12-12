"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { AppLayout } from "@/components/layouts/AppLayout";
import { useAuthSession } from "@/components/providers/AuthSessionProvider";
import { ActionMenu, ActionMenuItem } from "@/components/ui/ActionMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import {
  FinanceExpenseItem,
  FinanceInvoiceItem,
  FinancePendingPo,
  useDeleteExpenseMutation,
  useExpensesQuery,
  useInvoicesQuery,
  usePendingPoQuery,
} from "@/lib/api/finance";
import { formatDate, formatRupiah } from "@/lib/client/format";
import { openProtectedDocument } from "@/lib/client/http";
import { CashflowTab } from "./_components/CashflowTab";
import { ExpenseDetailModal } from "./_components/ExpenseDetailModal";
import { ExpenseFormModal } from "./_components/ExpenseFormModal";
import { InvoiceDetailModal } from "./_components/InvoiceDetailModal";
import { MonthlyReportTab } from "./_components/MonthlyReportTab";
import {
  extractErrorMessage,
  formatExpenseCategoryLabel,
} from "./_components/utils";
import { VerifyPaymentModal } from "./_components/VerifyPaymentModal";
import { VerifyPoPaymentModal } from "./_components/VerifyPoPaymentModal";

type FinanceTab = "invoices" | "expenses" | "cashflow" | "report";

export default function FinancePage() {
  const { isManagerOrOwner, can } = useAuthSession();
  const { showToast } = useToast();

  const canViewFinance = can("FINANCE", "view");
  const canCreateFinance = can("FINANCE", "create");
  const canEditFinance = can("FINANCE", "edit");
  const canDeleteFinance = can("FINANCE", "delete");

  const [activeTab, setActiveTab] = useState<FinanceTab>("invoices");

  // Filter Invoice
  const [invStatusFilter, setInvStatusFilter] = useState<string>("ALL");
  const [invTypeFilter, setInvTypeFilter] = useState<string>("ALL");

  // Filter Biaya
  const [expCategoryFilter, setExpCategoryFilter] = useState<string>("ALL");
  const [expDateFrom, setExpDateFrom] = useState<string>("");
  const [expDateTo, setExpDateTo] = useState<string>("");

  // State Modal
  const [verifyingInvoice, setVerifyingInvoice] = useState<FinanceInvoiceItem | null>(null);
  const [verifyingPo, setVerifyingPo] = useState<FinancePendingPo | null>(null);
  const [detailInvoice, setDetailInvoice] = useState<FinanceInvoiceItem | null>(null);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<FinanceExpenseItem | null>(null);
  const [detailExpense, setDetailExpense] = useState<FinanceExpenseItem | null>(null);
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<FinanceExpenseItem | null>(null);

  // Queries
  const invoicesQuery = useInvoicesQuery(
    {
      payment_status: invStatusFilter,
      invoice_type: invTypeFilter,
      limit: 100,
    },
    canViewFinance,
  );

  const expensesQuery = useExpensesQuery(
    {
      category: expCategoryFilter,
      date_from: expDateFrom || undefined,
      date_to: expDateTo || undefined,
      limit: 100,
    },
    canViewFinance,
  );

  const pendingPoQuery = usePendingPoQuery(canViewFinance);
  const pendingPos = useMemo(
    () => pendingPoQuery.data?.items ?? [],
    [pendingPoQuery.data],
  );
  const [pendingPoPage, setPendingPoPage] = useState(1);
  const [pendingPoJump, setPendingPoJump] = useState("");
  const pendingPoPageSize = 4;
  const pendingPoTotalPages = Math.max(1, Math.ceil(pendingPos.length / pendingPoPageSize));
  const currentPendingPoPage = Math.min(pendingPoPage, pendingPoTotalPages);
  const pagedPendingPos = useMemo(
    () =>
      pendingPos.slice(
        (currentPendingPoPage - 1) * pendingPoPageSize,
        currentPendingPoPage * pendingPoPageSize,
      ),
    [pendingPos, currentPendingPoPage],
  );

  const deleteExpenseMutation = useDeleteExpenseMutation();

  const invoices = useMemo(() => invoicesQuery.data?.items ?? [], [invoicesQuery.data]);
  const expenses = useMemo(() => expensesQuery.data?.items ?? [], [expensesQuery.data]);
  const unpaidInvoicesCount = useMemo(
    () => invoices.filter((i) => i.payment_status !== "Lunas" && i.order.order_status !== "Dibatalkan").length,
    [invoices],
  );

  const handleConfirmDeleteExpense = async () => {
    if (!deleteExpenseTarget) return;
    try {
      await deleteExpenseMutation.mutateAsync(deleteExpenseTarget.expense_id);
      showToast("Data biaya berhasil dihapus", "info");
      setDeleteExpenseTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal menghapus data biaya."), "error");
    }
  };

  if (!canViewFinance) {
    return (
      <AppLayout>
        <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-slate-200 bg-white px-8 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Akses Ditolak (403)</h1>
          <p className="mt-2 text-sm text-slate-600">
            Anda tidak memiliki izin melihat modul Finance &amp; Accounting. Owner dapat mengatur
            izin akses lewat menu <strong>Pengguna &amp; Hak Akses</strong>.
          </p>
        </div>
      </AppLayout>
    );
  }

  const invoiceColumns: ColumnDef<FinanceInvoiceItem>[] = [
    {
      key: "inv",
      header: "No. Invoice",
      render: (i) => (
        <div>
          <p className="font-semibold text-slate-900">{i.invoice_number}</p>
          <p className="text-xs text-slate-500">Order: {i.order.order_number}</p>
        </div>
      ),
    },
    {
      key: "cust",
      header: "Pelanggan & Jenis",
      render: (i) => (
        <div>
          <p className="font-medium text-slate-900">{i.order.customer.customer_name}</p>
          <p className="text-xs text-slate-500">
            {i.invoice_type === "DP_50"
              ? "Tagihan DP 50%"
              : i.invoice_type === "PELUNASAN"
                ? "Pelunasan + Ongkir"
                : "Bayar Penuh (B2C)"}
          </p>
        </div>
      ),
    },
    {
      key: "date",
      header: "Tanggal Terbit",
      render: (i) => <span className="text-xs">{formatDate(i.issued_date)}</span>,
    },
    {
      key: "billed",
      header: "Tagihan / Terbayar",
      align: "right",
      render: (i) => (
        <div>
          <p className="font-semibold text-slate-900 tabular-nums">
            {formatRupiah(i.total_billed)}
          </p>
          {Number(i.amount_paid) > 0 && Number(i.remaining_amount) > 0 && (
            <p className="text-[11px] text-amber-700 tabular-nums">
              Sisa: {formatRupiah(i.remaining_amount)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (i) => (
        <div className="flex flex-wrap items-center gap-1">
          <StatusBadge status={i.payment_status} />
          {i.order.order_status === "Dibatalkan" && (
            <StatusBadge status="Dibatalkan" label="Order Batal" />
          )}
        </div>
      ),
    },
    {
      key: "action",
      header: "Aksi",
      align: "center",
      render: (i) => {
        const items: ActionMenuItem[] = [
          {
            label: "Detail & Riwayat Bayar",
            icon: <Eye className="h-3.5 w-3.5" />,
            onClick: () => setDetailInvoice(i),
          },
        ];
        const isOrderCancelled = i.order.order_status === "Dibatalkan";
        const hasRemaining = Number(i.remaining_amount) > 0;
        const latestProofPayment = [...i.payments].reverse().find((p) => Boolean(p.proof_file_path));

        if (hasRemaining && !isOrderCancelled && canEditFinance) {
          items.push({
            label: "Verifikasi Pembayaran",
            icon: <CheckCircle2 className="h-3.5 w-3.5" />,
            variant: "primary",
            onClick: () => setVerifyingInvoice(i),
          });
        }

        items.push({
          label: "Unduh PDF Invoice",
          icon: <FileText className="h-3.5 w-3.5" />,
          onClick: async () => {
            try {
              await openProtectedDocument(
                `/api/v1/finance/invoices/${i.invoice_id}/pdf`,
                `${i.invoice_number}.pdf`,
              );
            } catch (err) {
              showToast(extractErrorMessage(err, "Gagal mengunduh PDF invoice."), "error");
            }
          },
        });

        if (latestProofPayment) {
          items.push({
            label: "Lihat / Unduh Bukti Bayar",
            icon: <ExternalLink className="h-3.5 w-3.5" />,
            onClick: async () => {
              try {
                await openProtectedDocument(
                  `/api/v1/finance/payments/${latestProofPayment.payment_id}/proof`,
                );
              } catch (err) {
                showToast(extractErrorMessage(err, "Gagal membuka bukti pembayaran."), "error");
              }
            },
          });
        }

        return <ActionMenu items={items} ariaLabel={`Aksi untuk ${i.invoice_number}`} />;
      },
    },
  ];

  const expenseColumns: ColumnDef<FinanceExpenseItem>[] = [
    {
      key: "date",
      header: "Tanggal",
      render: (e) => <span className="text-xs">{formatDate(e.expense_date)}</span>,
    },
    {
      key: "category",
      header: "Kategori",
      render: (e) => {
        const label = formatExpenseCategoryLabel(e.category);
        return <StatusBadge status={label} label={label} />;
      },
    },
    {
      key: "desc",
      header: "Keterangan",
      render: (e) => <p className="font-medium text-slate-900">{e.description}</p>,
    },
    {
      key: "po_ref",
      header: "Rujukan PO & Order B2B",
      render: (e) =>
        e.purchase_order ? (
          <div className="text-xs">
            <p className="font-semibold text-slate-900">{e.purchase_order.po_number}</p>
            <p className="text-[11px] text-emerald-800">
              Order: {e.purchase_order.order.order_number}
            </p>
            <p className="text-[11px] text-slate-500">
              {e.purchase_order.order.customer.customer_name}
            </p>
          </div>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: "by",
      header: "Dicatat Oleh",
      render: (e) => <span className="text-xs text-slate-600">{e.recorder.full_name}</span>,
    },
    {
      key: "amount",
      header: "Nominal",
      align: "right",
      render: (e) => (
        <span className="font-semibold text-red-700 tabular-nums">{formatRupiah(e.amount)}</span>
      ),
    },
    {
      key: "action",
      header: "Aksi",
      align: "center",
      render: (e) => {
        const isScmReadOnly = e.category === "Pembelian_Supplier" || e.po_id !== null;
        if (isScmReadOnly) {
          return (
            <button
              type="button"
              onClick={() => setDetailExpense(e)}
              aria-label={`Lihat detail biaya #${e.expense_id}`}
              title="Lihat detail biaya"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
            >
              <Eye className="h-4 w-4" />
            </button>
          );
        }

        const items: ActionMenuItem[] = [
          {
            label: "Lihat Detail",
            icon: <Eye className="h-3.5 w-3.5" />,
            onClick: () => setDetailExpense(e),
          },
        ];
        if (canEditFinance) {
          items.push({
            label: "Edit Biaya",
            icon: <Pencil className="h-3.5 w-3.5" />,
            onClick: () => {
              setEditingExpense(e);
              setExpenseModalOpen(true);
            },
          });
        }
        if (canDeleteFinance) {
          items.push({
            label: "Hapus Biaya",
            icon: <Trash2 className="h-3.5 w-3.5" />,
            variant: "danger",
            onClick: () => setDeleteExpenseTarget(e),
          });
        }
        return <ActionMenu items={items} ariaLabel={`Aksi biaya #${e.expense_id}`} />;
      },
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="Finance & Accounting"
        description="Kelola invoice DP 50% & pelunasan, verifikasi pembayaran, pencatatan biaya, arus kas, dan laporan keuangan bulanan."
        actions={
          canCreateFinance ? (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" />
              Catat Biaya
            </button>
          ) : null
        }
      />

      {!canEditFinance && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Anda masuk dengan izin <strong>Lihat Saja (View-Only)</strong> pada modul Finance.
          Verifikasi pembayaran dan pencatatan biaya dinonaktifkan sesuai matriks RBAC.
        </div>
      )}

      {/* Tabs Modul Finance */}
      <Tabs
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: "invoices", label: "Invoice & Verifikasi", badgeCount: unpaidInvoicesCount },
          { id: "expenses", label: "Biaya (Expenses)", badgeCount: pendingPos.length },
          { id: "cashflow", label: "Arus Kas & Piutang" },
          { id: "report", label: "Laporan Bulanan (Owner & Manager)" },
        ]}
      />

      {/* TAB 1: INVOICE & VERIFIKASI */}
      {activeTab === "invoices" &&
        (invoicesQuery.isLoading ? (
          <TableSkeleton rows={6} columns={6} showToolbar />
        ) : invoicesQuery.isError ? (
          <QueryErrorState
            title="Gagal memuat daftar invoice"
            message="Tidak dapat mengambil data invoice dari server."
            onRetry={() => void invoicesQuery.refetch()}
            retrying={invoicesQuery.isFetching}
          />
        ) : (
          <DataTable
            data={invoices}
            columns={invoiceColumns}
            rowKey={(i) => i.invoice_id}
            searchPlaceholder="Cari nomor invoice, order, atau pelanggan..."
            searchKeys={(i) =>
              `${i.invoice_number} ${i.order.order_number} ${i.order.customer.customer_name}`
            }
            emptyTitle="Belum ada invoice"
            emptyDescription="Invoice otomatis terbit ketika pesanan baru dibuat di modul Sales & Marketing."
            filters={
              <>
                <select
                  aria-label="Filter status pembayaran"
                  value={invStatusFilter}
                  onChange={(e) => setInvStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="Belum_Bayar">Belum Bayar</option>
                  <option value="DP_Terbayar">DP Terbayar</option>
                  <option value="Lunas">Lunas</option>
                </select>
                <select
                  aria-label="Filter jenis invoice"
                  value={invTypeFilter}
                  onChange={(e) => setInvTypeFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="ALL">Semua Jenis</option>
                  <option value="DP_50">DP 50% (B2B)</option>
                  <option value="PELUNASAN">Pelunasan (B2B)</option>
                  <option value="FULL">Bayar Penuh (B2C)</option>
                </select>
              </>
            }
          />
        ))}

      {/* TAB 2: BIAYA (EXPENSES) */}
      {activeTab === "expenses" && (
        <div className="space-y-5">
          {pendingPos.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-amber-950">
                    PO Supplier Menunggu Verifikasi Pembayaran ({pendingPos.length})
                  </h3>
                  <p className="text-xs text-amber-800">
                    Unggah bukti pembayaran &amp; verifikasi agar PO dapat diterima oleh tim SCM.
                  </p>
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {pagedPendingPos.map((po) => (
                  <div
                    key={po.po_id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5 text-xs shadow-2xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{po.po_number}</span>
                        <span className="font-bold text-red-700 tabular-nums">
                          {formatRupiah(po.total_cost)}
                        </span>
                      </div>
                      <p className="font-medium text-slate-700">{po.supplier.supplier_name}</p>
                      <p className="text-[11px] text-emerald-800">
                        Order B2B: {po.order.order_number} ({po.order.customer.customer_name})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {po.items
                          .map((it) => `${it.material_name} (${it.qty_ordered} ${it.unit})`)
                          .join(", ")}
                      </p>
                    </div>
                    {canEditFinance && (
                      <button
                        type="button"
                        onClick={() => setVerifyingPo(po)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-900 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verifikasi &amp; Upload Bukti Bayar
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {pendingPoTotalPages > 1 && (
                <div className="mt-3 flex flex-col items-center justify-between gap-2 border-t border-amber-200/80 pt-3 text-xs text-amber-900 sm:flex-row">
                  <span>
                    Menampilkan {(currentPendingPoPage - 1) * pendingPoPageSize + 1}–
                    {Math.min(currentPendingPoPage * pendingPoPageSize, pendingPos.length)} dari{" "}
                    {pendingPos.length} PO menunggu
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPendingPoPage((p) => Math.max(1, p - 1))}
                      disabled={currentPendingPoPage <= 1}
                      aria-label="Halaman PO sebelumnya"
                      className="inline-flex items-center rounded-md border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-2 font-medium tabular-nums">
                      Hal {currentPendingPoPage} / {pendingPoTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingPoPage((p) => Math.min(pendingPoTotalPages, p + 1))
                      }
                      disabled={currentPendingPoPage >= pendingPoTotalPages}
                      aria-label="Halaman PO berikutnya"
                      className="inline-flex items-center rounded-md border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-50 disabled:opacity-40"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const num = Math.floor(Number(pendingPoJump));
                        if (Number.isFinite(num) && num >= 1 && num <= pendingPoTotalPages) {
                          setPendingPoPage(num);
                          setPendingPoJump("");
                        }
                      }}
                      className="ml-1 flex items-center gap-1"
                    >
                      <input
                        type="number"
                        min={1}
                        max={pendingPoTotalPages}
                        value={pendingPoJump}
                        onChange={(e) => setPendingPoJump(e.target.value)}
                        placeholder="Hal"
                        aria-label="Lompat ke halaman PO"
                        className="w-14 rounded-md border border-amber-300 bg-white px-2 py-1 text-center text-xs tabular-nums"
                      />
                      <button
                        type="submit"
                        className="rounded-md border border-amber-300 bg-white px-2 py-1 font-medium text-amber-900 hover:bg-amber-50"
                      >
                        Go
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {expensesQuery.isLoading ? (
            <TableSkeleton rows={6} columns={5} showToolbar />
          ) : expensesQuery.isError ? (
            <QueryErrorState
              title="Gagal memuat catatan biaya"
              message="Tidak dapat mengambil daftar biaya operasional dari server."
              onRetry={() => void expensesQuery.refetch()}
              retrying={expensesQuery.isFetching}
            />
          ) : (
            <DataTable
              data={expenses}
              columns={expenseColumns}
              rowKey={(e) => e.expense_id}
              searchPlaceholder="Cari keterangan, kategori, nomor PO, atau order B2B..."
              searchKeys={(e) =>
                `${e.description} ${formatExpenseCategoryLabel(e.category)} ${e.purchase_order?.po_number ?? ""} ${e.purchase_order?.order.order_number ?? ""} ${e.purchase_order?.order.customer.customer_name ?? ""}`
              }
              emptyTitle="Belum ada catatan biaya"
              emptyDescription="Catat pengeluaran operasional atau verifikasi PO supplier dari modul SCM."
              filters={
                <>
                  <select
                    aria-label="Filter kategori biaya"
                    value={expCategoryFilter}
                    onChange={(e) => setExpCategoryFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                  >
                    <option value="ALL">Semua Kategori</option>
                    <option value="Pembelian_Supplier">Pembelian Supplier</option>
                    <option value="Operasional">Operasional</option>
                    <option value="Kemasan">Kemasan</option>
                    <option value="Ongkir">Ongkir</option>
                    <option value="Lain">Lain</option>
                  </select>
                  <input
                    type="date"
                    aria-label="Biaya dari tanggal"
                    value={expDateFrom}
                    onChange={(e) => setExpDateFrom(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                  />
                  <input
                    type="date"
                    aria-label="Biaya sampai tanggal"
                    value={expDateTo}
                    onChange={(e) => setExpDateTo(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                  />
                  {(expDateFrom || expDateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpDateFrom("");
                        setExpDateTo("");
                      }}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Reset Tgl
                    </button>
                  )}
                </>
              }
            />
          )}
        </div>
      )}

      {/* TAB 3: ARUS KAS & PIUTANG */}
      {activeTab === "cashflow" && <CashflowTab />}

      {/* TAB 4: LAPORAN BULANAN */}
      {activeTab === "report" && <MonthlyReportTab isManagerOrOwner={isManagerOrOwner} />}

      {/* MODALS */}
      <InvoiceDetailModal
        invoice={detailInvoice}
        onClose={() => setDetailInvoice(null)}
      />

      <VerifyPaymentModal
        invoice={verifyingInvoice}
        onClose={() => setVerifyingInvoice(null)}
      />

      <VerifyPoPaymentModal
        po={verifyingPo}
        onClose={() => setVerifyingPo(null)}
      />

      <ExpenseDetailModal
        expense={detailExpense}
        onClose={() => setDetailExpense(null)}
      />

      <ExpenseFormModal
        open={expenseModalOpen}
        editingExpense={editingExpense}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
      />

      <ConfirmDialog
        open={deleteExpenseTarget !== null}
        title="Hapus Catatan Biaya?"
        description={`Biaya "${deleteExpenseTarget?.description ?? ""}" sebesar ${formatRupiah(deleteExpenseTarget?.amount ?? "0.00")} akan dihapus permanen.`}
        confirmLabel="Hapus"
        danger
        loading={deleteExpenseMutation.isPending}
        onConfirm={handleConfirmDeleteExpense}
        onClose={() => setDeleteExpenseTarget(null)}
      />
    </AppLayout>
  );
}
