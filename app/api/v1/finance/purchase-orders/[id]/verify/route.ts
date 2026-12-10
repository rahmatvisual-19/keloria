import { ok } from "@/lib/response";
import { parseBody, parseParams } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { financeIdParamSchema, verifyPoPaymentSchema } from "@/modules/finance/schema";
import { verifyPoPaymentService } from "@/modules/finance/service";

/**
 * POST /api/v1/finance/purchase-orders/:id/verify
 * Wajib izin FINANCE.edit + unggah bukti pembayaran (multipart/form-data).
 * Setelah terverifikasi, mencatat Expense Pembelian_Supplier dan membuka status Diterima di SCM.
 */
export const POST = withAuth<{ id: string }>(
  async (request, { params, user }) => {
    const { id } = parseParams(await params, financeIdParamSchema);
    const contentType = request.headers.get("content-type") ?? "";

    let rawInput;
    let proofFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const fileEntry = formData.get("proof_file");
      if (fileEntry instanceof File && fileEntry.size > 0) {
        proofFile = fileEntry;
      }
      rawInput = verifyPoPaymentSchema.parse({
        payment_date: formData.get("payment_date") || undefined,
        payment_method: formData.get("payment_method"),
        proof_note: formData.get("proof_note") || null,
      });
    } else {
      rawInput = await parseBody(request, verifyPoPaymentSchema);
    }

    const result = await verifyPoPaymentService(id, rawInput, user.user_id, proofFile, user);
    return ok(result, "Pembayaran PO Supplier berhasil diverifikasi.");
  },
  { permission: ["FINANCE", "edit"] },
);
