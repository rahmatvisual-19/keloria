"use client";

import React, { useMemo, useState } from "react";
import { Ban, Eye, Pencil, Plus, ShieldAlert } from "lucide-react";
import { AppLayout } from "@/components/layouts/AppLayout";
import { useAuthSession } from "@/components/providers/AuthSessionProvider";
import { ActionMenu, ActionMenuItem } from "@/components/ui/ActionMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ColumnDef, DataTable } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import {
  SalesCustomer,
  SalesOrderListItem,
  SalesProduct,
  useCustomersQuery,
  useDeleteCustomerMutation,
  useDeleteProductMutation,
  useOrdersQuery,
  useProductsQuery,
  useSalesMaterialsQuery,
  useUpdateCustomerMutation,
  useUpdateProductMutation,
} from "@/lib/api/sales";
import { formatDate, formatRupiah } from "@/lib/client/format";
import { OrderStatus } from "@/lib/types/domain";
import { CancelOrderModal } from "./_components/CancelOrderModal";
import { CreateOrderModal } from "./_components/CreateOrderModal";
import { CustomerFormModal } from "./_components/CustomerFormModal";
import { OrderDetailModal } from "./_components/OrderDetailModal";
import { ProductFormModal } from "./_components/ProductFormModal";
import { SalesDashboardTab } from "./_components/SalesDashboardTab";
import {
  extractErrorMessage,
  formatChannelLabel,
  NON_CANCELLABLE,
  TableLoadingState,
} from "./_components/utils";

type SalesTab = "orders" | "products" | "customers" | "dashboard";

export default function SalesPage() {
  const { isOwner, can } = useAuthSession();
  const { showToast } = useToast();

  const canViewSales = can("SALES", "view");
  const canCreateSales = can("SALES", "create");
  const canEditSales = can("SALES", "edit");
  const canDeleteSales = can("SALES", "delete");
  const canViewScm = can("SCM", "view");

  const [activeTab, setActiveTab] = useState<SalesTab>("orders");
  const [channelFilter, setChannelFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  // State modal
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SalesOrderListItem | null>(null);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<SalesProduct | null>(null);
  const [deactivateProductTarget, setDeactivateProductTarget] = useState<SalesProduct | null>(null);

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<SalesCustomer | null>(null);
  const [deactivateCustomerTarget, setDeactivateCustomerTarget] = useState<SalesCustomer | null>(
    null,
  );

  // Queries
  const ordersQuery = useOrdersQuery(
    {
      channel: channelFilter,
      status: statusFilter,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      limit: 100,
    },
    canViewSales,
  );
  const productsQuery = useProductsQuery({ limit: 100 }, canViewSales);
  const customersQuery = useCustomersQuery({ limit: 100 }, canViewSales);
  const materialsQuery = useSalesMaterialsQuery(canViewSales && canViewScm);

  // Mutations untuk soft-delete & reaktivasi
  const updateProductMutation = useUpdateProductMutation();
  const deleteProductMutation = useDeleteProductMutation();
  const updateCustomerMutation = useUpdateCustomerMutation();
  const deleteCustomerMutation = useDeleteCustomerMutation();

  const orders = useMemo(() => ordersQuery.data?.items ?? [], [ordersQuery.data]);
  const products = useMemo(() => productsQuery.data?.items ?? [], [productsQuery.data]);
  const activeProducts = useMemo(() => products.filter((p) => p.is_active), [products]);
  const customers = useMemo(() => customersQuery.data?.items ?? [], [customersQuery.data]);
  const activeCustomers = useMemo(() => customers.filter((c) => c.is_active), [customers]);
  const materials = useMemo(() => materialsQuery.data ?? [], [materialsQuery.data]);

  const handleConfirmDeactivateProduct = async () => {
    if (!deactivateProductTarget) return;
    try {
      await deleteProductMutation.mutateAsync(deactivateProductTarget.product_id);
      showToast(`Produk ${deactivateProductTarget.sku_code} dinonaktifkan`, "info");
      setDeactivateProductTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal menonaktifkan produk."), "error");
    }
  };

  const handleReactivateProduct = async (prod: SalesProduct) => {
    try {
      await updateProductMutation.mutateAsync({
        productId: prod.product_id,
        payload: { is_active: true },
      });
      showToast(`Produk ${prod.sku_code} diaktifkan kembali`);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal mengaktifkan produk."), "error");
    }
  };

  const handleConfirmDeactivateCustomer = async () => {
    if (!deactivateCustomerTarget) return;
    try {
      await deleteCustomerMutation.mutateAsync(deactivateCustomerTarget.customer_id);
      showToast(`Pelanggan ${deactivateCustomerTarget.customer_name} dinonaktifkan`, "info");
      setDeactivateCustomerTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal menonaktifkan pelanggan."), "error");
    }
  };

  const handleReactivateCustomer = async (cust: SalesCustomer) => {
    try {
      await updateCustomerMutation.mutateAsync({
        customerId: cust.customer_id,
        payload: { is_active: true },
      });
      showToast(`Pelanggan ${cust.customer_name} diaktifkan kembali`);
    } catch (err) {
      showToast(extractErrorMessage(err, "Gagal mengaktifkan pelanggan."), "error");
    }
  };

  // Guard RBAC SALES.view
  if (!canViewSales) {
    return (
      <AppLayout>
        <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-slate-200 bg-white px-8 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Akses Ditolak (403)</h1>
          <p className="mt-2 text-sm text-slate-600">
            Anda tidak memiliki izin melihat modul Sales &amp; Marketing. Hubungi Owner bila
            memerlukan akses.
          </p>
        </div>
      </AppLayout>
    );
  }

  // Definisi kolom tabel
  const orderColumns: ColumnDef<SalesOrderListItem>[] = [
    {
      key: "order_number",
      header: "No. Pesanan",
      render: (o) => (
        <div>
          <p className="font-semibold text-slate-900">{o.order_number}</p>
          <p className="text-xs text-slate-500">{formatDate(o.order_date)}</p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Pelanggan",
      render: (o) => (
        <div>
          <p className="font-medium text-slate-900">{o.customer.customer_name}</p>
          <div className="mt-0.5">
            <StatusBadge status={o.customer.customer_type} />
          </div>
        </div>
      ),
    },
    {
      key: "channel",
      header: "Kanal / Skema",
      render: (o) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{formatChannelLabel(o.order_channel)}</p>
          <p className="text-slate-500">{o.payment_scheme === "DP_50" ? "DP 50%" : "Bayar Penuh"}</p>
        </div>
      ),
    },
    {
      key: "total",
      header: "Total Pesanan",
      align: "right",
      render: (o) => (
        <div>
          <p className="font-semibold text-slate-900 tabular-nums">{formatRupiah(o.total_amount)}</p>
          {Number(o.shipping_cost) > 0 && (
            <p className="text-[11px] text-slate-500 tabular-nums">
              + Ongkir {formatRupiah(o.shipping_cost)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (o) => <StatusBadge status={o.order_status} />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "center",
      render: (o) => {
        const items: ActionMenuItem[] = [
          {
            label: "Lihat Detail Pesanan",
            icon: <Eye className="h-3.5 w-3.5" />,
            variant: "primary",
            onClick: () => setSelectedOrderId(o.order_id),
          },
        ];
        if (!NON_CANCELLABLE.has(o.order_status) && canEditSales) {
          items.push({
            label: "Batalkan Pesanan",
            icon: <Ban className="h-3.5 w-3.5" />,
            variant: "danger",
            onClick: () => setCancelTarget(o),
          });
        }
        return <ActionMenu ariaLabel={`Aksi untuk ${o.order_number}`} items={items} />;
      },
    },
  ];

  const productColumns: ColumnDef<SalesProduct>[] = [
    {
      key: "sku",
      header: "SKU",
      render: (p) => (
        <span className="font-mono text-xs font-semibold text-slate-800">{p.sku_code}</span>
      ),
    },
    {
      key: "name",
      header: "Produk & Varian",
      render: (p) => (
        <div>
          <p className="font-medium text-slate-900">{p.product_name}</p>
          <p className="text-xs text-slate-500">
            {p.variant_size ? `${p.variant_size} • ` : ""}
            {p.category}
          </p>
        </div>
      ),
    },
    {
      key: "price",
      header: "Harga Satuan",
      align: "right",
      render: (p) => <span className="font-semibold tabular-nums">{formatRupiah(p.unit_price)}</span>,
    },
    {
      key: "stock",
      header: "Stok Online / Min",
      align: "center",
      render: (p) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
            p.is_low_stock ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {p.stock_online} / {p.min_stock_threshold} {p.unit}
        </span>
      ),
    },
    {
      key: "bom",
      header: "Komposisi BOM",
      render: (p) => (
        <p className="max-w-xs text-xs text-slate-600">
          {p.bom_items.length === 0
            ? "Belum diatur"
            : p.bom_items
                .map((b) => `${b.material_name} (${b.qty_per_unit} ${b.unit})`)
                .join(", ")}
        </p>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => <StatusBadge status={p.is_active ? "Aktif" : "Nonaktif"} />,
    },
    {
      key: "action",
      header: "Aksi",
      align: "center",
      render: (p) => {
        const items: ActionMenuItem[] = [];
        if (canEditSales) {
          items.push({
            label: "Edit Produk & BOM",
            icon: <Pencil className="h-3.5 w-3.5" />,
            onClick: () => {
              setEditingProduct(p);
              setProductModalOpen(true);
            },
          });
        }
        if (canDeleteSales && p.is_active) {
          items.push({
            label: "Nonaktifkan Produk",
            variant: "danger",
            onClick: () => setDeactivateProductTarget(p),
          });
        } else if (canEditSales && !p.is_active) {
          items.push({
            label: "Aktifkan Produk",
            variant: "primary",
            onClick: () => handleReactivateProduct(p),
          });
        }
        return items.length > 0 ? (
          <ActionMenu ariaLabel={`Aksi untuk ${p.sku_code}`} items={items} />
        ) : (
          <span className="text-xs text-slate-400">-</span>
        );
      },
    },
  ];

  const customerColumns: ColumnDef<SalesCustomer>[] = [
    {
      key: "name",
      header: "Nama Pelanggan",
      render: (c) => <span className="font-semibold text-slate-900">{c.customer_name}</span>,
    },
    {
      key: "type",
      header: "Tipe",
      render: (c) => <StatusBadge status={c.customer_type} />,
    },
    {
      key: "phone",
      header: "Telepon",
      render: (c) => <span className="text-xs text-slate-700">{c.default_phone ?? "-"}</span>,
    },
    {
      key: "address",
      header: "Alamat",
      render: (c) => <span className="text-xs text-slate-600">{c.default_address ?? "-"}</span>,
    },
    {
      key: "orders",
      header: "Riwayat Order",
      align: "center",
      render: (c) => <span className="font-semibold tabular-nums">{c.total_orders}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (c) => <StatusBadge status={c.is_active ? "Aktif" : "Nonaktif"} />,
    },
    {
      key: "action",
      header: "Aksi",
      align: "center",
      render: (c) => {
        const items: ActionMenuItem[] = [];
        if (canEditSales) {
          items.push({
            label: "Edit Pelanggan",
            icon: <Pencil className="h-3.5 w-3.5" />,
            onClick: () => {
              setEditingCustomer(c);
              setCustomerModalOpen(true);
            },
          });
        }
        if (canDeleteSales && c.is_active) {
          items.push({
            label: "Nonaktifkan Pelanggan",
            variant: "danger",
            onClick: () => setDeactivateCustomerTarget(c),
          });
        } else if (canEditSales && !c.is_active) {
          items.push({
            label: "Aktifkan Pelanggan",
            variant: "primary",
            onClick: () => handleReactivateCustomer(c),
          });
        }
        return items.length > 0 ? (
          <ActionMenu ariaLabel={`Aksi untuk ${c.customer_name}`} items={items} />
        ) : (
          <span className="text-xs text-slate-400">-</span>
        );
      },
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="Sales & Marketing"
        description="Kelola pesanan PO B2B (DP 50%), pesanan ritel B2C, katalog produk beserta BOM, dan data pelanggan."
        actions={
          canCreateSales ? (
            <div className="flex flex-wrap gap-2">
              {activeTab === "products" && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setProductModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-900 bg-white px-4 py-2 text-sm font-medium text-emerald-900 hover:bg-emerald-50"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Produk
                </button>
              )}
              {activeTab === "customers" && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustomer(null);
                    setCustomerModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-900 bg-white px-4 py-2 text-sm font-medium text-emerald-900 hover:bg-emerald-50"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Pelanggan
                </button>
              )}
              <button
                type="button"
                onClick={() => setCreateOrderOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
              >
                <Plus className="h-4 w-4" />
                Buat Pesanan Baru
              </button>
            </div>
          ) : null
        }
      />

      {/* Tabs Modul Sales */}
      <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { id: "orders", label: "Pesanan & Pelacakan" },
            { id: "products", label: "Katalog Produk & BOM" },
            { id: "customers", label: "Pelanggan" },
            { id: "dashboard", label: "Dasbor Penjualan (Owner)" },
          ] as { id: SalesTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? "bg-emerald-900 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PESANAN & PELACAKAN */}
      {activeTab === "orders" &&
        (ordersQuery.isLoading ? (
          <TableLoadingState rows={6} />
        ) : ordersQuery.isError ? (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
            <span>Gagal memuat daftar pesanan dari server.</span>
            <button
              type="button"
              onClick={() => void ordersQuery.refetch()}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
            >
              Muat Ulang
            </button>
          </div>
        ) : (
          <DataTable
            data={orders}
            columns={orderColumns}
            rowKey={(o) => o.order_id}
            searchPlaceholder="Cari nomor pesanan, penerima, atau pelanggan..."
            searchKeys={(o) => `${o.order_number} ${o.customer.customer_name} ${o.recipient_name}`}
            emptyTitle="Belum ada pesanan"
            emptyDescription="Klik 'Buat Pesanan Baru' untuk mencatat PO B2B atau pesanan ritel online B2C."
            filters={
              <>
                <select
                  aria-label="Filter kanal pesanan"
                  value={channelFilter}
                  onChange={(e) => setChannelFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="ALL">Semua Kanal</option>
                  <option value="PO_Besar">PO Besar (B2B)</option>
                  <option value="Online">Online (B2C)</option>
                </select>
                <select
                  aria-label="Filter status pesanan"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="ALL">Semua Status</option>
                  {(
                    [
                      "Menunggu_Pembayaran",
                      "DP_Lunas",
                      "Produksi",
                      "Packing",
                      "Karantina",
                      "Siap_Kirim",
                      "Dikirim",
                      "Selesai",
                      "Dibatalkan",
                    ] as OrderStatus[]
                  ).map((st) => (
                    <option key={st} value={st}>
                      {st.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label="Dari tanggal"
                  title="Dari tanggal"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                />
                <input
                  type="date"
                  aria-label="Sampai tanggal"
                  title="Sampai tanggal"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                />
                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom("");
                      setDateTo("");
                    }}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Reset Tgl
                  </button>
                )}
              </>
            }
          />
        ))}

      {/* TAB 2: KATALOG PRODUK & BOM */}
      {activeTab === "products" &&
        (productsQuery.isLoading ? (
          <TableLoadingState rows={6} />
        ) : productsQuery.isError ? (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
            <span>Gagal memuat katalog produk dari server.</span>
            <button
              type="button"
              onClick={() => void productsQuery.refetch()}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
            >
              Muat Ulang
            </button>
          </div>
        ) : (
          <DataTable
            data={products}
            columns={productColumns}
            rowKey={(p) => p.product_id}
            searchPlaceholder="Cari SKU, nama produk, atau kategori..."
            searchKeys={(p) => `${p.sku_code} ${p.product_name} ${p.category}`}
            emptyTitle="Belum ada produk"
            emptyDescription="Tambahkan produk katalog Keloria beserta komposisi BOM-nya."
          />
        ))}

      {/* TAB 3: PELANGGAN */}
      {activeTab === "customers" &&
        (customersQuery.isLoading ? (
          <TableLoadingState rows={6} />
        ) : customersQuery.isError ? (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
            <span>Gagal memuat daftar pelanggan dari server.</span>
            <button
              type="button"
              onClick={() => void customersQuery.refetch()}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
            >
              Muat Ulang
            </button>
          </div>
        ) : (
          <DataTable
            data={customers}
            columns={customerColumns}
            rowKey={(c) => c.customer_id}
            searchPlaceholder="Cari nama pelanggan, telepon, atau alamat..."
            searchKeys={(c) =>
              `${c.customer_name} ${c.default_phone ?? ""} ${c.default_address ?? ""} ${c.customer_type}`
            }
            emptyTitle="Belum ada pelanggan"
            emptyDescription="Tambahkan data pelanggan mitra B2B atau pembeli ritel B2C."
          />
        ))}

      {/* TAB 4: DASBOR PENJUALAN (OWNER-ONLY) */}
      {activeTab === "dashboard" && <SalesDashboardTab isOwner={isOwner} />}

      {/* MODALS */}
      <CreateOrderModal
        open={createOrderOpen}
        activeCustomers={activeCustomers}
        activeProducts={activeProducts}
        onClose={() => setCreateOrderOpen(false)}
      />

      <OrderDetailModal
        orderId={selectedOrderId}
        onClose={() => setSelectedOrderId(null)}
      />

      <CancelOrderModal
        order={cancelTarget}
        onClose={() => setCancelTarget(null)}
      />

      <ProductFormModal
        open={productModalOpen}
        editingProduct={editingProduct}
        suggestedSku={`KLR-${String(products.length + 1).padStart(3, "0")}`}
        materials={materials}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProduct(null);
        }}
      />

      <CustomerFormModal
        open={customerModalOpen}
        editingCustomer={editingCustomer}
        onClose={() => {
          setCustomerModalOpen(false);
          setEditingCustomer(null);
        }}
      />

      <ConfirmDialog
        open={deactivateProductTarget !== null}
        title={`Nonaktifkan Produk ${deactivateProductTarget?.sku_code ?? ""}?`}
        description="Produk akan disembunyikan dari pilihan pesanan baru (soft-delete), namun histori pesanan lama tetap aman."
        confirmLabel="Nonaktifkan"
        danger
        loading={deleteProductMutation.isPending}
        onConfirm={handleConfirmDeactivateProduct}
        onClose={() => setDeactivateProductTarget(null)}
      />

      <ConfirmDialog
        open={deactivateCustomerTarget !== null}
        title={`Nonaktifkan Pelanggan ${deactivateCustomerTarget?.customer_name ?? ""}?`}
        description="Pelanggan tidak akan muncul pada form pesanan baru (soft-delete), namun riwayat order tetap tersimpan."
        confirmLabel="Nonaktifkan"
        danger
        loading={deleteCustomerMutation.isPending}
        onConfirm={handleConfirmDeactivateCustomer}
        onClose={() => setDeactivateCustomerTarget(null)}
      />
    </AppLayout>
  );
}
