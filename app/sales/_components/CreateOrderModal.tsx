"use client";

import React, { useMemo, useState } from "react";
import { Trash2, UserPlus, X } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";
import {
  SalesCustomer,
  SalesProduct,
  useCreateCustomerMutation,
  useCreateOrderMutation,
} from "@/lib/api/sales";
import { formatRupiah } from "@/lib/client/format";
import { addMoney, calculateDp50, toDecimalString } from "@/lib/money";
import { CustomerType, OrderChannel } from "@/lib/types/domain";
import { SearchableOption, SearchableSelect } from "./SearchableSelect";
import { extractErrorMessage } from "./utils";

interface CreateOrderModalProps {
  open: boolean;
  activeCustomers: SalesCustomer[];
  activeProducts: SalesProduct[];
  onClose: () => void;
}

function CreateOrderModalBody({
  activeCustomers,
  activeProducts,
  onClose,
}: Omit<CreateOrderModalProps, "open">) {
  const { showToast } = useToast();
  const createOrderMutation = useCreateOrderMutation();
  const createCustomerMutation = useCreateCustomerMutation();

  const defaultCust = activeCustomers[0];
  const defaultProd = activeProducts[0];

  const [channel, setChannel] = useState<OrderChannel>(
    defaultCust?.customer_type === "B2C" ? "Online" : "PO Besar",
  );
  const [customerId, setCustomerId] = useState<number>(defaultCust?.customer_id ?? 0);
  const [inlineCustomerOpen, setInlineCustomerOpen] = useState(activeCustomers.length === 0);
  const [inlineCustName, setInlineCustName] = useState("");
  const [inlineCustType, setInlineCustType] = useState<CustomerType>("B2B");
  const [inlineCustPhone, setInlineCustPhone] = useState("");
  const [inlineCustAddress, setInlineCustAddress] = useState("");
  const [recipientName, setRecipientName] = useState(defaultCust?.customer_name ?? "");
  const [recipientPhone, setRecipientPhone] = useState(defaultCust?.default_phone ?? "");
  const [shippingAddress, setShippingAddress] = useState(defaultCust?.default_address ?? "");
  const [shippingCost, setShippingCost] = useState("0");
  const [draftItems, setDraftItems] = useState<{ product_id: number; qty: number }[]>(
    defaultProd ? [{ product_id: defaultProd.product_id, qty: 1 }] : [],
  );
  const [formError, setFormError] = useState<string | null>(null);

  const customerOptions: SearchableOption[] = useMemo(
    () =>
      activeCustomers.map((c) => ({
        value: c.customer_id,
        label: c.customer_name,
        subtitle: [c.default_phone, c.default_address].filter(Boolean).join(" • ") || undefined,
        badge: c.customer_type,
        badgeTone: c.customer_type === "B2B" ? "emerald" : "slate",
        searchText: `${c.customer_name} ${c.customer_type} ${c.default_phone ?? ""} ${c.default_address ?? ""}`,
      })),
    [activeCustomers],
  );

  const productOptions: SearchableOption[] = useMemo(
    () =>
      activeProducts.map((p) => {
        const variantPart = p.variant_size ? ` (${p.variant_size})` : "";
        return {
          value: p.product_id,
          label: `${p.sku_code} — ${p.product_name}${variantPart}`,
          subtitle: `${formatRupiah(p.unit_price)} / ${p.unit} • ${p.category}`,
          badge: `Stok: ${p.stock_online}`,
          badgeTone: p.is_low_stock ? "amber" : "emerald",
          searchText: `${p.sku_code} ${p.product_name} ${p.variant_size ?? ""} ${p.category} ${p.unit}`,
        };
      }),
    [activeProducts],
  );

  const draftTotal = useMemo(() => {
    return draftItems.reduce((sum, item) => {
      const prod = activeProducts.find((p) => p.product_id === item.product_id);
      if (!prod) return sum;
      return sum + Number(prod.unit_price) * item.qty;
    }, 0);
  }, [draftItems, activeProducts]);

  const normalizedB2cShipping = useMemo(() => {
    if (channel !== "Online") return "0.00";
    const parsed = Math.max(0, Number(shippingCost) || 0);
    return toDecimalString(parsed);
  }, [channel, shippingCost]);

  const draftDpPreview = useMemo(() => {
    if (channel !== "PO Besar") return "0.00";
    return calculateDp50(toDecimalString(draftTotal));
  }, [channel, draftTotal]);

  const draftFullInvoicePreview = useMemo(() => {
    return addMoney(toDecimalString(draftTotal), normalizedB2cShipping);
  }, [draftTotal, normalizedB2cShipping]);

  const handleCustomerChange = (id: number) => {
    setCustomerId(id);
    const cust = activeCustomers.find((c) => c.customer_id === id);
    if (cust) {
      setRecipientName(cust.customer_name);
      setRecipientPhone(cust.default_phone ?? "");
      setShippingAddress(cust.default_address ?? "");
      setChannel(cust.customer_type === "B2B" ? "PO Besar" : "Online");
      if (cust.customer_type === "B2B") setShippingCost("0");
    }
  };

  const handleAddInlineCustomer = async () => {
    if (inlineCustName.trim().length < 2) {
      setFormError("Nama pelanggan baru minimal 2 karakter.");
      return;
    }
    setFormError(null);
    try {
      const created = await createCustomerMutation.mutateAsync({
        customer_name: inlineCustName.trim(),
        customer_type: inlineCustType,
        default_phone: inlineCustPhone.trim() || null,
        default_address: inlineCustAddress.trim() || null,
      });
      setCustomerId(created.customer_id);
      setRecipientName(created.customer_name);
      setRecipientPhone(created.default_phone ?? "");
      setShippingAddress(created.default_address ?? "");
      setChannel(created.customer_type === "B2B" ? "PO Besar" : "Online");
      setInlineCustomerOpen(false);
      setInlineCustName("");
      setInlineCustPhone("");
      setInlineCustAddress("");
      showToast(`Pelanggan ${created.customer_name} berhasil ditambahkan`);
    } catch (err) {
      setFormError(extractErrorMessage(err, "Gagal menambahkan pelanggan baru."));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!customerId) {
      setFormError("Silakan pilih pelanggan atau tambahkan pelanggan baru terlebih dahulu.");
      return;
    }
    if (
      recipientName.trim().length < 2 ||
      recipientPhone.trim().length < 6 ||
      shippingAddress.trim().length < 5
    ) {
      setFormError(
        "Nama penerima (min. 2 karakter), telepon (min. 6 digit), dan alamat pengiriman (min. 5 karakter) wajib diisi.",
      );
      return;
    }
    if (draftItems.length === 0 || draftItems.some((i) => i.product_id <= 0 || i.qty <= 0)) {
      setFormError("Minimal 1 item produk dengan jumlah lebih dari 0.");
      return;
    }

    try {
      const result = await createOrderMutation.mutateAsync({
        customer_id: customerId,
        order_channel: channel === "PO Besar" ? "PO_Besar" : "Online",
        recipient_name: recipientName.trim(),
        recipient_phone: recipientPhone.trim(),
        shipping_address: shippingAddress.trim(),
        shipping_cost: channel === "Online" ? normalizedB2cShipping : "0.00",
        items: draftItems,
      });

      onClose();
      const isB2B = result.order.order_channel === "PO_Besar";
      showToast(
        `Pesanan ${result.order.order_number} berhasil disimpan`,
        "success",
        isB2B
          ? `Invoice DP 50% (${result.invoice.invoice_number}) senilai ${formatRupiah(result.invoice.total_billed)} terbit otomatis.`
          : `Invoice FULL (${result.invoice.invoice_number}) senilai ${formatRupiah(result.invoice.total_billed)} terbit & stok online diperbarui.`,
      );
    } catch (err) {
      setFormError(extractErrorMessage(err, "Gagal menyimpan pesanan."));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-lg font-bold text-slate-900">Buat Pesanan Baru</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Kanal & Skema Pembayaran" required>
              <select
                value={channel}
                onChange={(e) => {
                  const next = e.target.value as OrderChannel;
                  setChannel(next);
                  if (next === "PO Besar") setShippingCost("0");
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="PO Besar">PO Besar (B2B — DP 50%)</option>
                <option value="Online">Online (B2C — Bayar Penuh)</option>
              </select>
            </FormField>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-slate-700">
                  Pelanggan <span className="text-red-600">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setInlineCustomerOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {inlineCustomerOpen ? "Tutup Form" : "Pelanggan Baru"}
                </button>
              </div>
              <SearchableSelect
                ariaLabel="Pilih pelanggan"
                options={customerOptions}
                value={customerId}
                onChange={handleCustomerChange}
                placeholder="Pilih pelanggan..."
                searchPlaceholder="Cari nama, tipe B2B/B2C, atau telepon..."
                emptyText="Pelanggan tidak ditemukan. Klik 'Pelanggan Baru' untuk menambahkan."
              />
            </div>
          </div>

          {/* Form Buat Pelanggan Inline */}
          {inlineCustomerOpen && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <p className="text-xs font-bold text-emerald-950">Tambah Pelanggan Baru (Inline)</p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  value={inlineCustName}
                  onChange={(e) => setInlineCustName(e.target.value)}
                  placeholder="Nama pelanggan / perusahaan"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <select
                  value={inlineCustType}
                  onChange={(e) => setInlineCustType(e.target.value as CustomerType)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="B2B">Mitra B2B</option>
                  <option value="B2C">Retail (B2C)</option>
                </select>
                <input
                  type="text"
                  value={inlineCustPhone}
                  onChange={(e) => setInlineCustPhone(e.target.value)}
                  placeholder="No. Telepon"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inlineCustAddress}
                  onChange={(e) => setInlineCustAddress(e.target.value)}
                  placeholder="Alamat lengkap"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={createCustomerMutation.isPending}
                  onClick={handleAddInlineCustomer}
                  className="rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {createCustomerMutation.isPending ? "Menyimpan..." : "Pakai Pelanggan Ini"}
                </button>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nama Penerima" required>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </FormField>
            <FormField label="Telepon Penerima" required>
              <input
                type="text"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </FormField>
          </div>

          <FormField label="Alamat Pengiriman" required>
            <textarea
              rows={2}
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </FormField>

          {channel === "Online" && (
            <FormField
              label="Ongkos Kirim (Rp) — Opsional"
              hint="Untuk kanal Online (B2C), ongkir langsung ditambahkan ke Invoice FULL."
            >
              <input
                type="number"
                min={0}
                value={shippingCost}
                onChange={(e) => setShippingCost(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums sm:w-56"
              />
            </FormField>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Daftar Produk</span>
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [
                    ...prev,
                    { product_id: activeProducts[0]?.product_id ?? 0, qty: 1 },
                  ])
                }
                className="text-xs font-semibold text-emerald-800 hover:underline"
              >
                + Tambah Baris
              </button>
            </div>
            <div className="space-y-2">
              {draftItems.map((item, idx) => {
                const selectedProd = activeProducts.find((p) => p.product_id === item.product_id);
                const isStockInsufficient =
                  channel === "Online" &&
                  selectedProd !== undefined &&
                  item.qty > selectedProd.stock_online;

                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <SearchableSelect
                          ariaLabel={`Pilih produk baris ${idx + 1}`}
                          options={productOptions}
                          value={item.product_id}
                          onChange={(pid) =>
                            setDraftItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, product_id: pid } : row)),
                            )
                          }
                          placeholder="Pilih produk..."
                          searchPlaceholder="Cari SKU, nama produk, varian, atau kategori..."
                          emptyText="Produk tidak ditemukan."
                        />
                      </div>
                      <input
                        type="number"
                        min={1}
                        aria-label={`Jumlah produk baris ${idx + 1}`}
                        value={item.qty}
                        onChange={(e) => {
                          const qty = Math.max(1, Number(e.target.value) || 1);
                          setDraftItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, qty } : row)),
                          );
                        }}
                        className={`w-24 shrink-0 rounded-lg border px-3 py-2 text-right text-sm tabular-nums ${
                          isStockInsufficient ? "border-amber-400 bg-amber-50/40" : "border-slate-300"
                        }`}
                      />
                      {draftItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="shrink-0 rounded-lg p-2 text-red-600 hover:bg-red-50"
                          aria-label="Hapus baris"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {isStockInsufficient && selectedProd && (
                      <p className="text-[11px] font-medium text-amber-700">
                        Stok online {selectedProd.sku_code} tidak mencukupi (tersedia:{" "}
                        {selectedProd.stock_online} {selectedProd.unit}, diminta: {item.qty}).
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-700">Total Nilai Pesanan</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatRupiah(draftTotal)}
              </span>
            </div>
            {channel === "PO Besar" ? (
              <div className="mt-1.5 flex justify-between border-t border-emerald-200 pt-1.5">
                <span className="font-medium text-emerald-900">
                  Pratinjau Tagihan Invoice DP 50% (Otomatis)
                </span>
                <span className="font-bold text-emerald-900 tabular-nums">
                  {formatRupiah(draftDpPreview)}
                </span>
              </div>
            ) : (
              <div className="mt-1.5 flex justify-between border-t border-emerald-200 pt-1.5">
                <span className="font-medium text-emerald-900">
                  Pratinjau Invoice FULL (Item + Ongkir)
                </span>
                <span className="font-bold text-emerald-900 tabular-nums">
                  {formatRupiah(draftFullInvoicePreview)}
                </span>
              </div>
            )}
          </div>

          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={createOrderMutation.isPending}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={createOrderMutation.isPending}
              className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {createOrderMutation.isPending ? "Menyimpan..." : "Simpan Pesanan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CreateOrderModal(props: CreateOrderModalProps) {
  if (!props.open) return null;
  return <CreateOrderModalBody {...props} />;
}
