import { ok } from "@/lib/response";
import { withAuth } from "@/lib/withAuth";
import { listPendingPurchaseOrdersService } from "@/modules/finance/service";

/**
 * GET /api/v1/finance/purchase-orders/pending
 * Daftar PO Supplier berstatus Dipesan yang belum diverifikasi pembayarannya oleh Finance.
 */
export const GET = withAuth(
  async () => {
    const items = await listPendingPurchaseOrdersService();
    return ok({ items });
  },
  { permission: ["FINANCE", "view"] },
);
