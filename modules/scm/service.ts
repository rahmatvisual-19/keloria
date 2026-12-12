import { PoStatus, Prisma } from "@prisma/client";
import { recordActivityLog } from "@/lib/activity-log";
import { generateDocumentNumber } from "@/lib/doc-number";
import { BadRequestError, NotFoundError } from "@/lib/errors";
import { addMoney, calculateSettlement, multiplyMoney, toDecimalString } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { tryAutoSendGatewayWhatsApp } from "@/modules/whatsapp/service";

export interface ScmActor {
  user_id: number;
  full_name: string;
  role_name: string;
}

const TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
};

async function safeRecordScmActivity(
  actor: ScmActor | undefined,
  action: "CREATE" | "UPDATE" | "STATUS_CHANGE" | "DEACTIVATE",
  entityRef: string,
  description: string,
) {
  if (!actor) return;
  try {
    await recordActivityLog({
      userId: actor.user_id,
      actorName: actor.full_name,
      actorRole: actor.role_name,
      moduleCode: "SCM",
      action,
      entityRef,
      description,
    });
  } catch {
    // Jangan gagalkan transaksi utama bila audit log terkendala
  }
}
import {
  AUTO_COMPLETE_NOTE,
  assertShipmentPaymentGuard,
  assertValidOrderTransition,
  assertValidPoTransition,
  calculateBomRequirements,
  getShippedAutoCompleteCutoff,
  isEligibleBomOrderStatus,
} from "./rules";
import {
  AdvanceOrderStatusInput,
  CreateMaterialInput,
  CreatePurchaseOrderInput,
  CreateSupplierInput,
  ListPoQuery,
  StockPreparationInput,
  UpdateMaterialInput,
  UpdatePoStatusInput,
  UpdateSupplierInput,
} from "./schema";

// ============================================================================
// 1. BAHAN BAKU (MATERIALS)
// ============================================================================

export async function listMaterialsService(options?: { includeInactive?: boolean }) {
  const rows = await prisma.material.findMany({
    where: options?.includeInactive ? undefined : { is_active: true },
    orderBy: [{ is_active: "desc" }, { material_id: "asc" }],
  });
  return rows.map((m) => ({
    ...m,
    default_cost: toDecimalString(m.default_cost.toString()),
  }));
}

export async function createMaterialService(input: CreateMaterialInput, actor?: ScmActor) {
  const saved = await prisma.material.create({
    data: {
      material_name: input.material_name,
      unit: input.unit,
      default_cost: toDecimalString(input.default_cost),
    },
  });

  await safeRecordScmActivity(
    actor,
    "CREATE",
    saved.material_name,
    `Menambahkan bahan baku ${saved.material_name} (${saved.unit}).`,
  );

  return { ...saved, default_cost: toDecimalString(saved.default_cost.toString()) };
}

export async function updateMaterialService(
  materialId: number,
  input: UpdateMaterialInput,
  actor?: ScmActor,
) {
  const existing = await prisma.material.findUnique({ where: { material_id: materialId } });
  if (!existing) throw new NotFoundError("Bahan baku tidak ditemukan.");

  const saved = await prisma.material.update({
    where: { material_id: materialId },
    data: {
      ...(input.material_name !== undefined ? { material_name: input.material_name } : {}),
      ...(input.unit !== undefined ? { unit: input.unit } : {}),
      ...(input.default_cost !== undefined
        ? { default_cost: toDecimalString(input.default_cost) }
        : {}),
      ...(input.is_active !== undefined ? { is_active: input.is_active } : {}),
    },
  });

  await safeRecordScmActivity(
    actor,
    input.is_active === false && existing.is_active ? "DEACTIVATE" : "UPDATE",
    saved.material_name,
    input.is_active === true && !existing.is_active
      ? `Mengaktifkan kembali bahan baku ${saved.material_name} (${saved.unit}).`
      : `Memperbarui bahan baku ${saved.material_name} (${saved.unit}).`,
  );

  return { ...saved, default_cost: toDecimalString(saved.default_cost.toString()) };
}

export async function deactivateMaterialService(materialId: number, actor?: ScmActor) {
  const existing = await prisma.material.findUnique({ where: { material_id: materialId } });
  if (!existing) throw new NotFoundError("Bahan baku tidak ditemukan.");

  const saved = await prisma.material.update({
    where: { material_id: materialId },
    data: { is_active: false },
  });

  await safeRecordScmActivity(
    actor,
    "DEACTIVATE",
    existing.material_name,
    `Menonaktifkan bahan baku ${existing.material_name}.`,
  );

  return { material_id: saved.material_id, is_active: saved.is_active };
}

// ============================================================================
// 2. SUPPLIER
// ============================================================================

export async function listSuppliersService(options?: { includeInactive?: boolean }) {
  return prisma.supplier.findMany({
    where: options?.includeInactive ? undefined : { is_active: true },
    orderBy: [{ is_active: "desc" }, { supplier_id: "asc" }],
  });
}

export async function createSupplierService(input: CreateSupplierInput, actor?: ScmActor) {
  const saved = await prisma.supplier.create({
    data: {
      supplier_name: input.supplier_name,
      contact_person: input.contact_person ?? null,
      phone: input.phone ?? null,
      address: input.address ?? null,
    },
  });

  await safeRecordScmActivity(
    actor,
    "CREATE",
    saved.supplier_name,
    `Menambahkan supplier baru ${saved.supplier_name}.`,
  );

  return saved;
}

export async function updateSupplierService(
  supplierId: number,
  input: UpdateSupplierInput,
  actor?: ScmActor,
) {
  const existing = await prisma.supplier.findUnique({ where: { supplier_id: supplierId } });
  if (!existing) throw new NotFoundError("Supplier tidak ditemukan.");

  const saved = await prisma.supplier.update({
    where: { supplier_id: supplierId },
    data: input,
  });

  await safeRecordScmActivity(
    actor,
    input.is_active === false && existing.is_active ? "DEACTIVATE" : "UPDATE",
    saved.supplier_name,
    input.is_active === true && !existing.is_active
      ? `Mengaktifkan kembali supplier ${saved.supplier_name}.`
      : `Memperbarui data supplier ${saved.supplier_name}.`,
  );

  return saved;
}

export async function deactivateSupplierService(supplierId: number, actor?: ScmActor) {
  const existing = await prisma.supplier.findUnique({ where: { supplier_id: supplierId } });
  if (!existing) throw new NotFoundError("Supplier tidak ditemukan.");

  const saved = await prisma.supplier.update({
    where: { supplier_id: supplierId },
    data: { is_active: false },
  });

  await safeRecordScmActivity(
    actor,
    "DEACTIVATE",
    existing.supplier_name,
    `Menonaktifkan supplier ${existing.supplier_name}.`,
  );

  return { supplier_id: saved.supplier_id, is_active: saved.is_active };
}

// ============================================================================
// 2B. DAFTAR ORDER UNTUK PAPAN PRODUKSI & KALKULATOR BOM SCM
// ============================================================================

/**
 * Menyelesaikan otomatis pesanan berstatus `Dikirim` yang telah melewati 14 hari sejak `shipped_at`.
 * Bersifat idempoten dan aman terhadap eksekusi bersamaan.
 */
export async function autoCompleteOverdueShippedOrders(
  actorUserId?: number,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = getShippedAutoCompleteCutoff(now);

  const overdueOrders = await prisma.order.findMany({
    where: {
      order_status: "Dikirim",
      shipped_at: { lte: cutoff },
    },
    select: {
      order_id: true,
      created_by: true,
    },
    take: 100,
  });

  if (overdueOrders.length === 0) return 0;

  let completedCount = 0;
  for (const order of overdueOrders) {
    try {
      const completed = await prisma.$transaction(
        async (tx) => {
          const updated = await tx.order.updateMany({
            where: {
              order_id: order.order_id,
              order_status: "Dikirim",
              shipped_at: { lte: cutoff },
            },
            data: {
              order_status: "Selesai",
            },
          });

          if (updated.count === 0) return false;

          await tx.orderStatusLog.create({
            data: {
              order_id: order.order_id,
              from_status: "Dikirim",
              to_status: "Selesai",
              changed_by: actorUserId ?? order.created_by,
              note: AUTO_COMPLETE_NOTE,
            },
          });

          return true;
        },
        TX_OPTIONS,
      );

      if (completed) completedCount += 1;
    } catch {
      // Jangan gagalkan query daftar order jika salah satu auto-complete terkendala
    }
  }

  return completedCount;
}

export async function listScmOrdersService(actorUserId?: number) {
  await autoCompleteOverdueShippedOrders(actorUserId);

  const rows = await prisma.order.findMany({
    where: {
      order_status: { not: "Dibatalkan" },
    },
    include: {
      customer: { select: { customer_id: true, customer_name: true, customer_type: true } },
      items: {
        include: {
          product: {
            select: { product_id: true, sku_code: true, product_name: true, stock_online: true },
          },
        },
      },
      purchase_orders: {
        select: { po_id: true, po_number: true, po_status: true },
      },
      invoices: {
        select: {
          invoice_id: true,
          invoice_number: true,
          invoice_type: true,
          payment_status: true,
        },
      },
      whatsapp_logs: {
        where: { event_type: "ORDER_SHIPPED" },
        orderBy: { created_at: "desc" },
        take: 1,
        select: {
          wa_log_id: true,
          send_mode: true,
          delivery_status: true,
          created_at: true,
        },
      },
    },
    orderBy: { order_date: "desc" },
    take: 150,
  });

  return rows.map((o) => {
    const finalInvoice = o.invoices.find((inv) =>
      o.order_channel === "PO_Besar"
        ? inv.invoice_type === "PELUNASAN"
        : inv.invoice_type === "FULL",
    );
    const hasZeroStock = o.items.some((it) => it.product.stock_online <= 0);
    const hasPo = o.purchase_orders.length > 0;
    const hasReceivedPo = o.purchase_orders.some(
      (po) => po.po_status === "Diterima" || po.po_status === "Selesai",
    );
    const requiresSupplierPo = o.order_channel === "PO_Besar" && hasZeroStock && !hasReceivedPo;

    return {
      order_id: o.order_id,
      order_number: o.order_number,
      order_date: o.order_date.toISOString(),
      order_channel: o.order_channel,
      order_status: o.order_status,
      shipping_cost: toDecimalString(o.shipping_cost.toString()),
      total_amount: toDecimalString(o.total_amount.toString()),
      quarantine_doc_number: o.quarantine_doc_number,
      tracking_number: o.tracking_number,
      shipped_at: o.shipped_at ? o.shipped_at.toISOString() : null,
      settlement_paid: finalInvoice?.payment_status === "Lunas",
      has_zero_stock: hasZeroStock,
      has_po: hasPo,
      has_received_po: hasReceivedPo,
      requires_supplier_po: requiresSupplierPo,
      last_shipped_wa: o.whatsapp_logs[0]
        ? {
            wa_log_id: o.whatsapp_logs[0].wa_log_id,
            send_mode: o.whatsapp_logs[0].send_mode as "MANUAL_LINK" | "GATEWAY_API",
            delivery_status: o.whatsapp_logs[0].delivery_status as
              | "PENDING_CLICK"
              | "SENT"
              | "FAILED",
            created_at: o.whatsapp_logs[0].created_at.toISOString(),
          }
        : null,
      customer: o.customer,
      items: o.items.map((it) => ({
        order_item_id: it.order_item_id,
        product_id: it.product_id,
        qty: it.qty,
        sku_code: it.product.sku_code,
        product_name: it.product.product_name,
      })),
    };
  });
}

// ============================================================================
// 3. KALKULATOR KEBUTUHAN BAHAN (BOM) PER ORDER
// ============================================================================

export async function calculateOrderBomService(orderId: number) {
  const order = await prisma.order.findUnique({
    where: { order_id: orderId },
    include: {
      customer: { select: { customer_name: true } },
      items: {
        include: {
          product: {
            include: {
              bom_items: {
                include: { material: true },
              },
            },
          },
        },
      },
    },
  });

  if (!order) throw new NotFoundError("Pesanan tidak ditemukan.");
  if (order.order_channel !== "PO_Besar") {
    throw new BadRequestError("Kalkulator BOM hanya berlaku untuk pesanan B2B (PO Besar).");
  }
  if (!isEligibleBomOrderStatus(order.order_status)) {
    throw new BadRequestError(
      "Kalkulator BOM hanya tersedia untuk order B2B pada tahap DP Lunas atau Produksi.",
    );
  }

  const requirements = calculateBomRequirements(
    order.items.map((item) => ({
      qty: item.qty,
      bom: item.product.bom_items.map((b) => ({
        material_id: b.material_id,
        material_name: b.material.material_name,
        unit: b.material.unit,
        default_cost: b.material.default_cost.toString(),
        qty_per_unit: Number(b.qty_per_unit),
      })),
    })),
  );

  const estimatedTotal = requirements.reduce(
    (sum, r) => addMoney(sum, r.estimated_subtotal),
    "0.00",
  );

  return {
    order_id: order.order_id,
    order_number: order.order_number,
    customer_name: order.customer.customer_name,
    order_status: order.order_status,
    requirements,
    estimated_total_cost: estimatedTotal,
  };
}

// ============================================================================
// 4. PURCHASE ORDERS (PO SUPPLIER)
// ============================================================================

export async function listPurchaseOrdersService(query: ListPoQuery) {
  const where: Prisma.PurchaseOrderWhereInput = {
    ...(query.po_status ? { po_status: query.po_status as PoStatus } : {}),
    ...(query.supplier_id ? { supplier_id: query.supplier_id } : {}),
    ...(query.order_id ? { order_id: query.order_id } : {}),
    ...(query.search
      ? {
          OR: [
            { po_number: { contains: query.search, mode: "insensitive" } },
            { order: { order_number: { contains: query.search, mode: "insensitive" } } },
            { supplier: { supplier_name: { contains: query.search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await prisma.$transaction([
    prisma.purchaseOrder.findMany({
      where,
      include: {
        order: { select: { order_id: true, order_number: true } },
        supplier: { select: { supplier_id: true, supplier_name: true } },
        items: { include: { material: { select: { material_name: true } } } },
        expense: {
          select: {
            expense_id: true,
            expense_date: true,
            recorder: { select: { full_name: true } },
          },
        },
      },
      orderBy: { po_date: "desc" },
      skip,
      take: query.limit,
    }),
    prisma.purchaseOrder.count({ where }),
  ]);

  return {
    items: items.map((po) => ({
      ...po,
      is_paid: po.expense !== null,
      paid_at: po.expense?.expense_date.toISOString() ?? null,
      paid_by_name: po.expense?.recorder.full_name ?? null,
      total_cost: toDecimalString(po.total_cost.toString()),
      items: po.items.map((it) => ({
        ...it,
        qty_ordered: Number(it.qty_ordered),
        package_cost: toDecimalString(it.package_cost.toString()),
        subtotal_cost: toDecimalString(it.subtotal_cost.toString()),
      })),
    })),
    total,
    page: query.page,
    limit: query.limit,
  };
}

export async function createPurchaseOrderService(
  input: CreatePurchaseOrderInput,
  actorUserId: number,
  actor?: ScmActor,
) {
  const result = await prisma.$transaction(
    async (tx) => {
      const order = await tx.order.findUnique({ where: { order_id: input.order_id } });
      if (!order) throw new NotFoundError("Pesanan tidak ditemukan.");
      if (!isEligibleBomOrderStatus(order.order_status)) {
        throw new BadRequestError(
          "PO supplier hanya dapat dibuat untuk order pada tahap DP Lunas atau Produksi.",
        );
      }

      const supplier = await tx.supplier.findUnique({ where: { supplier_id: input.supplier_id } });
      if (!supplier || !supplier.is_active) {
        throw new BadRequestError("Supplier tidak ditemukan atau berstatus nonaktif.");
      }

      let totalCost = "0.00";
      const builtItems = input.items.map((it) => {
        const pkg = toDecimalString(it.package_cost);
        const subtotal = multiplyMoney(pkg, it.qty_ordered);
        totalCost = addMoney(totalCost, subtotal);
        return {
          material_id: it.material_id,
          qty_ordered: it.qty_ordered.toFixed(4),
          unit: it.unit,
          package_cost: pkg,
          subtotal_cost: subtotal,
        };
      });

      const poNumber = await generateDocumentNumber(tx, "PO");

      const po = await tx.purchaseOrder.create({
        data: {
          po_number: poNumber,
          order_id: input.order_id,
          supplier_id: input.supplier_id,
          created_by: actorUserId,
          total_cost: totalCost,
          po_status: "Dipesan",
          items: { create: builtItems },
        },
        include: {
          supplier: true,
          order: { select: { order_number: true } },
          items: { include: { material: true } },
        },
      });

      return {
        ...po,
        total_cost: toDecimalString(po.total_cost.toString()),
      };
    },
    TX_OPTIONS,
  );

  await safeRecordScmActivity(
    actor,
    "CREATE",
    result.po_number,
    `Membuat PO Supplier ke ${result.supplier.supplier_name} untuk ${result.order.order_number} senilai Rp ${result.total_cost}.`,
  );

  return result;
}

/**
 * Memajukan status PO supplier (`Dipesan → Diterima → Selesai`).
 * Saat `Diterima`, otomatis membuat 1 record `expenses` kategori `Pembelian_Supplier`
 * secara idempoten (berdasarkan unique `po_id`).
 */
export async function updatePoStatusService(
  poId: number,
  input: UpdatePoStatusInput,
  _actorUserId: number,
  actor?: ScmActor,
) {
  let supplierName = "";

  const result = await prisma.$transaction(
    async (tx) => {
      const po = await tx.purchaseOrder.findUnique({
        where: { po_id: poId },
        include: { supplier: true, expense: true },
      });
      if (!po) throw new NotFoundError("PO supplier tidak ditemukan.");

      supplierName = po.supplier.supplier_name;

      assertValidPoTransition(po.po_status, input.po_status);

      if (input.po_status === "Diterima" && !po.expense) {
        throw new BadRequestError(
          "PO supplier belum diverifikasi pembayarannya oleh Finance & Accounting. Unggah bukti bayar dan verifikasi di modul Finance terlebih dahulu.",
        );
      }

      const updated = await tx.purchaseOrder.update({
        where: { po_id: poId },
        data: { po_status: input.po_status },
      });

      return {
        po_id: updated.po_id,
        po_number: updated.po_number,
        po_status: updated.po_status,
        expense_auto_created: false,
      };
    },
    TX_OPTIONS,
  );

  await safeRecordScmActivity(
    actor,
    "STATUS_CHANGE",
    result.po_number,
    result.po_status === "Diterima"
      ? `Menandai PO ${result.po_number} (${supplierName}) Diterima oleh SCM.`
      : `Menandai PO ${result.po_number} berstatus ${result.po_status}.`,
  );

  return result;
}

export async function getPurchaseOrderForPdfService(poId: number) {
  const po = await prisma.purchaseOrder.findUnique({
    where: { po_id: poId },
    include: {
      order: { select: { order_number: true } },
      supplier: true,
      creator: { select: { full_name: true } },
      items: { include: { material: true } },
    },
  });
  if (!po) throw new NotFoundError("PO supplier tidak ditemukan.");
  return po;
}

// ============================================================================
// 5. PELACAKAN PRODUKSI & LOGISTIK (TRANSISI STATUS ORDER)
// ============================================================================

export async function advanceOrderStatusService(
  orderId: number,
  input: AdvanceOrderStatusInput,
  actorUserId: number,
  actor?: ScmActor,
) {
  let prevStatus = "";

  const result = await prisma.$transaction(
    async (tx) => {
      const order = await tx.order.findUnique({
        where: { order_id: orderId },
        include: {
          invoices: true,
          items: { include: { product: { select: { stock_online: true } } } },
          purchase_orders: { select: { po_id: true, po_status: true } },
        },
      });
      if (!order) throw new NotFoundError("Pesanan tidak ditemukan.");

      prevStatus = order.order_status;

      assertValidOrderTransition(order.order_channel, order.order_status, input.to_status);

      if (order.order_channel === "PO_Besar" && input.to_status === "Produksi") {
        const hasZeroStock = order.items.some((it) => it.product.stock_online <= 0);
        const hasReceivedPo = order.purchase_orders.some(
          (po) => po.po_status === "Diterima" || po.po_status === "Selesai",
        );
        if (hasZeroStock && !hasReceivedPo) {
          throw new BadRequestError(
            order.purchase_orders.length === 0
              ? "Pesanan B2B dengan produk stok 0 harus melakukan pembelian bahan baku ke supplier terlebih dahulu di menu Kalkulator BOM & PO Supplier."
              : "PO Supplier untuk pesanan ini belum Diterima. Selesaikan verifikasi pembayaran di Finance dan tandai PO Diterima sebelum memulai produksi.",
          );
        }
      }

      // Guard pengiriman: cek apakah invoice pelunasan (B2B) atau invoice FULL (B2C) sudah Lunas
      const finalInvoice = order.invoices.find((inv) =>
        order.order_channel === "PO_Besar"
          ? inv.invoice_type === "PELUNASAN"
          : inv.invoice_type === "FULL",
      );
      assertShipmentPaymentGuard(input.to_status, finalInvoice?.payment_status === "Lunas");

      const nextShippingCost =
        input.shipping_cost !== undefined
          ? toDecimalString(input.shipping_cost)
          : toDecimalString(order.shipping_cost.toString());

      const updatedOrder = await tx.order.update({
        where: { order_id: orderId },
        data: {
          order_status: input.to_status,
          ...(input.to_status === "Karantina" && input.quarantine_doc_number !== undefined
            ? { quarantine_doc_number: input.quarantine_doc_number }
            : {}),
          ...(input.to_status === "Siap_Kirim" && input.shipping_cost !== undefined
            ? { shipping_cost: nextShippingCost }
            : {}),
          ...(input.to_status === "Dikirim"
            ? {
                shipped_at: order.shipped_at ?? new Date(),
                ...(input.tracking_number !== undefined
                  ? { tracking_number: input.tracking_number }
                  : {}),
              }
            : {}),
          status_logs: {
            create: {
              from_status: order.order_status,
              to_status: input.to_status,
              changed_by: actorUserId,
              note:
                input.note ??
                `Status diperbarui dari ${order.order_status.replaceAll("_", " ")} ke ${input.to_status.replaceAll("_", " ")}.`,
            },
          },
        },
      });

      // Aturan bisnis #7: saat order B2B masuk Siap_Kirim, terbitkan Invoice Pelunasan otomatis
      let settlementInvoice = null;
      if (order.order_channel === "PO_Besar" && input.to_status === "Siap_Kirim") {
        const existingSettlement = order.invoices.find((i) => i.invoice_type === "PELUNASAN");
        if (!existingSettlement) {
          const dpInvoice = order.invoices.find((i) => i.invoice_type === "DP_50");
          const dpAmount = dpInvoice ? dpInvoice.total_billed.toString() : "0.00";
          const settlementTotal = calculateSettlement(
            order.total_amount.toString(),
            dpAmount,
            nextShippingCost,
          );
          const invNumber = await generateDocumentNumber(tx, "INV");

          settlementInvoice = await tx.invoice.create({
            data: {
              invoice_number: invNumber,
              order_id: order.order_id,
              invoice_type: "PELUNASAN",
              total_billed: settlementTotal,
              shipping_cost_billed: nextShippingCost,
              payment_status: "Belum_Bayar",
            },
          });
        }
      }

      return {
        order_id: updatedOrder.order_id,
        order_number: updatedOrder.order_number,
        order_status: updatedOrder.order_status,
        shipping_cost: toDecimalString(updatedOrder.shipping_cost.toString()),
        quarantine_doc_number: updatedOrder.quarantine_doc_number,
        tracking_number: updatedOrder.tracking_number,
        shipped_at: updatedOrder.shipped_at ? updatedOrder.shipped_at.toISOString() : null,
        settlement_invoice: settlementInvoice
          ? {
              invoice_id: settlementInvoice.invoice_id,
              invoice_number: settlementInvoice.invoice_number,
              total_billed: toDecimalString(settlementInvoice.total_billed.toString()),
            }
          : null,
      };
    },
    TX_OPTIONS,
  );

  await safeRecordScmActivity(
    actor,
    "STATUS_CHANGE",
    result.order_number,
    `Memindahkan status ${prevStatus.replaceAll("_", " ")} → ${result.order_status.replaceAll("_", " ")}${
      result.settlement_invoice
        ? ` (${result.settlement_invoice.invoice_number} terbit otomatis)`
        : ""
    }.`,
  );

  const waSent =
    input.to_status === "Dikirim"
      ? await tryAutoSendGatewayWhatsApp(
          { event_type: "ORDER_SHIPPED", order_id: orderId },
          actorUserId,
          actor,
        )
      : null;

  return {
    ...result,
    wa_notification: waSent
      ? {
          wa_log_id: waSent.wa_log_id,
          send_mode: waSent.send_mode,
          delivery_status: waSent.delivery_status,
        }
      : null,
  };
}

// ============================================================================
// 6. ALERT STOCK & PERSIAPAN PRODUK (STOK ONLINE)
// ============================================================================

export async function getStockAlertsService() {
  const activeProducts = await prisma.product.findMany({
    where: { is_active: true },
    orderBy: { stock_online: "asc" },
  });

  const alerts = activeProducts
    .filter((p) => p.stock_online <= p.min_stock_threshold)
    .map((p) => ({
      product_id: p.product_id,
      sku_code: p.sku_code,
      product_name: p.product_name,
      variant_size: p.variant_size,
      unit: p.unit,
      stock_online: p.stock_online,
      min_stock_threshold: p.min_stock_threshold,
      deficit: Math.max(0, p.min_stock_threshold - p.stock_online),
    }));

  return {
    count: alerts.length,
    items: alerts,
  };
}

export async function recordStockPreparationService(
  input: StockPreparationInput,
  actor?: ScmActor,
) {
  const existing = await prisma.product.findUnique({ where: { product_id: input.product_id } });
  if (!existing || !existing.is_active) {
    throw new NotFoundError("Produk tidak ditemukan atau nonaktif.");
  }

  const updated = await prisma.product.update({
    where: { product_id: input.product_id },
    data: { stock_online: { increment: input.qty_added } },
  });

  await safeRecordScmActivity(
    actor,
    "UPDATE",
    updated.sku_code,
    `Menambah stok online +${input.qty_added} ${updated.unit} untuk ${updated.product_name}${
      input.note ? ` (${input.note})` : ""
    }.`,
  );

  return {
    product_id: updated.product_id,
    sku_code: updated.sku_code,
    product_name: updated.product_name,
    previous_stock: existing.stock_online,
    qty_added: input.qty_added,
    current_stock: updated.stock_online,
    production_date: input.production_date ?? new Date().toISOString().slice(0, 10),
    note: input.note ?? null,
  };
}
