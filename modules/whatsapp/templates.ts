import { formatRupiah } from "@/lib/client/format";
import { BadRequestError } from "@/lib/errors";
import { InvoiceType, OrderStatus } from "@/lib/types/domain";

/**
 * Menormalisasi nomor HP Indonesia ke format internasional `628xxx`
 * tanpa tanda `+`, spasi, atau tanda hubung.
 * Contoh:
 * - `0812-3456-7890` -> `6281234567890`
 * - `+62 812 3456 7890` -> `6281234567890`
 * - `62081234567890` -> `6281234567890`
 * - `81234567890` -> `6281234567890`
 */
export function normalizeIndonesianPhone(rawPhone: string | null | undefined): string {
  const digits = (rawPhone ?? "").replace(/\D/g, "");
  if (digits.length < 8) {
    throw new BadRequestError("Nomor WhatsApp pelanggan tidak valid (minimal 8 digit).");
  }

  let normalized = digits;
  if (normalized.startsWith("0")) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith("620")) {
    normalized = `62${normalized.slice(3)}`;
  } else if (normalized.startsWith("8")) {
    normalized = `62${normalized}`;
  }

  if (normalized.length < 10 || normalized.length > 16) {
    throw new BadRequestError("Nomor WhatsApp pelanggan tidak valid (harus 10–16 digit).");
  }

  return normalized;
}

/**
 * Menyusun tautan Click-to-Send WhatsApp Bisnis / WA Web gratis (`https://wa.me/62...`).
 */
export function buildWhatsAppClickToSendUrl(normalizedPhone: string, messageText: string): string {
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(messageText)}`;
}

export interface OrderCreatedTemplateInput {
  recipientName: string;
  orderNumber: string;
  orderChannel: "Online" | "PO_Besar";
  items: {
    productName: string;
    variantSize?: string | null;
    qty: number;
    subtotal: string;
  }[];
  totalAmount: string;
  shippingCost: string;
  invoiceNumber?: string | null;
  invoiceType?: InvoiceType | null;
  invoiceBilled?: string | null;
}

export function buildOrderCreatedMessage(input: OrderCreatedTemplateInput): string {
  const itemLines = input.items.map((it) => {
    const variant = it.variantSize ? ` (${it.variantSize})` : "";
    return `• ${it.qty}x ${it.productName}${variant} — ${formatRupiah(it.subtotal)}`;
  });

  const lines: string[] = [
    `Halo Kak *${input.recipientName}*,`,
    `Terima kasih telah memesan di *Keloria*! Berikut ringkasan pesanan Anda:`,
    ``,
    `*No. Pesanan:* ${input.orderNumber}`,
    `*Rincian Produk:*`,
    ...itemLines,
  ];

  if (Number(input.shippingCost) > 0) {
    lines.push(`*Ongkos Kirim:* ${formatRupiah(input.shippingCost)}`);
  }

  lines.push(`*Total Pesanan:* ${formatRupiah(input.totalAmount)}`);

  if (input.invoiceNumber && input.invoiceBilled) {
    const schemeLabel =
      input.invoiceType === "DP_50"
        ? "Tagihan DP 50%"
        : input.invoiceType === "PELUNASAN"
          ? "Tagihan Pelunasan"
          : "Tagihan Bayar Penuh";
    lines.push(``);
    lines.push(`*${schemeLabel} (${input.invoiceNumber}):* ${formatRupiah(input.invoiceBilled)}`);
  }

  lines.push(``);
  lines.push(
    input.orderChannel === "PO_Besar"
      ? `Silakan lakukan pembayaran DP 50% agar pesanan segera kami proses ke tahap pengadaan & produksi. Terima kasih!`
      : `Silakan lakukan pembayaran sesuai nominal tagihan di atas agar pesanan segera kami kemas. Terima kasih!`,
  );

  return lines.join("\n");
}

export interface PaymentVerifiedTemplateInput {
  recipientName: string;
  orderNumber: string;
  invoiceNumber: string;
  invoiceType: InvoiceType;
  amountPaid: string;
  paymentMethod?: string | null;
  orderStatus: OrderStatus;
}

function describeOrderStatusAfterPayment(status: OrderStatus): string {
  switch (status) {
    case "DP_Lunas":
      return "DP Lunas — pesanan Anda segera masuk tahap pengadaan & produksi.";
    case "Packing":
      return "Lunas & Packing — pesanan Anda sedang kami siapkan dan kemas.";
    case "Siap_Kirim":
      return "Lunas Siap Kirim — pesanan Anda siap dikirim dan nomor resi akan segera kami infokan.";
    case "Produksi":
      return "Sedang dalam proses produksi.";
    case "Karantina":
      return "Sedang dalam tahap karantina / pemeriksaan.";
    case "Dikirim":
      return "Pesanan telah dikirim.";
    case "Selesai":
      return "Pesanan selesai.";
    default:
      return status.replaceAll("_", " ");
  }
}

export function buildPaymentVerifiedMessage(input: PaymentVerifiedTemplateInput): string {
  const invoiceLabel =
    input.invoiceType === "DP_50"
      ? "DP 50%"
      : input.invoiceType === "PELUNASAN"
        ? "Pelunasan"
        : "Bayar Penuh";

  const lines = [
    `Halo Kak *${input.recipientName}*,`,
    `Pembayaran Anda untuk pesanan di *Keloria* telah kami terima dan *terverifikasi*:`,
    ``,
    `*No. Pesanan:* ${input.orderNumber}`,
    `*No. Invoice:* ${input.invoiceNumber} (${invoiceLabel})`,
    `*Nominal Diterima:* ${formatRupiah(input.amountPaid)}${input.paymentMethod ? ` (${input.paymentMethod})` : ""}`,
    `*Status Pesanan:* ${describeOrderStatusAfterPayment(input.orderStatus)}`,
    ``,
    `Terima kasih atas kepercayaan Anda berbelanja di Keloria!`,
  ];

  return lines.join("\n");
}

export interface OrderShippedTemplateInput {
  recipientName: string;
  orderNumber: string;
  trackingNumber: string;
  shippingAddress?: string | null;
  items: {
    productName: string;
    qty: number;
  }[];
}

export function buildOrderShippedMessage(input: OrderShippedTemplateInput): string {
  const itemSummary = input.items.map((it) => `• ${it.qty}x ${it.productName}`);
  const lines = [
    `Halo Kak *${input.recipientName}*,`,
    `Kabar baik! Pesanan Anda dari *Keloria* sudah *dikirim*:`,
    ``,
    `*No. Pesanan:* ${input.orderNumber}`,
    `*Nomor Resi:* ${input.trackingNumber}`,
    ...(input.shippingAddress ? [`*Alamat Tujuan:* ${input.shippingAddress}`] : []),
    ...(itemSummary.length > 0 ? [`*Ringkasan Paket:*`, ...itemSummary] : []),
    ``,
    `Mohon konfirmasi dengan membalas chat WhatsApp ini apabila paket sudah diterima dengan baik ya Kak.`,
    `Sebagai informasi, jika dalam 14 hari sejak pengiriman tidak ada kendala, pesanan akan otomatis kami tandai *Selesai*. Terima kasih!`,
  ];

  return lines.join("\n");
}

export interface ManualFollowupTemplateInput {
  recipientName: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  trackingNumber?: string | null;
}

export function buildManualFollowupMessage(input: ManualFollowupTemplateInput): string {
  const lines = [
    `Halo Kak *${input.recipientName}*,`,
    `Kami dari *Keloria* ingin menginformasikan pembaruan pesanan *${input.orderNumber}* (Status: *${input.orderStatus.replaceAll("_", " ")}*).`,
    ...(input.trackingNumber ? [`*Nomor Resi:* ${input.trackingNumber}`] : []),
    `Apabila ada pertanyaan atau konfirmasi penerimaan paket, silakan balas pesan ini. Terima kasih!`,
  ];

  return lines.join("\n");
}
