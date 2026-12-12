import { ForbiddenError } from "@/lib/errors";
import { hasPermission } from "@/lib/rbac";
import { created } from "@/lib/response";
import { parseBody } from "@/lib/validate";
import { withAuth } from "@/lib/withAuth";
import { prepareWhatsAppSchema } from "@/modules/whatsapp/schema";
import { prepareOrSendWhatsAppService } from "@/modules/whatsapp/service";

export const POST = withAuth(async (request, { user }) => {
  const canUseWa =
    hasPermission(user.permissions, "SALES", "view") ||
    hasPermission(user.permissions, "SCM", "view") ||
    hasPermission(user.permissions, "FINANCE", "view");

  if (!canUseWa) {
    throw new ForbiddenError("Anda tidak memiliki izin mengakses fitur WhatsApp Bisnis.");
  }

  const body = await parseBody(request, prepareWhatsAppSchema);
  const result = await prepareOrSendWhatsAppService(body, user.user_id, {
    user_id: user.user_id,
    full_name: user.full_name,
    role_name: user.role_name,
  });

  return created(
    result,
    result.delivery_status === "SENT"
      ? "Pesan WhatsApp berhasil dikirim otomatis melalui gateway."
      : "Pesan WhatsApp siap dikirim melalui WhatsApp Bisnis.",
  );
});
