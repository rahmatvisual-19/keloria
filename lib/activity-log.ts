import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export type ActivityModuleCode =
  | "AUTH"
  | "USERS"
  | "SALES"
  | "SCM"
  | "FINANCE"
  | "HR"
  | "ATTENDANCE";

export type ActivityActionCode =
  | "LOGIN"
  | "LOGOUT"
  | "CREATE"
  | "UPDATE"
  | "VERIFY"
  | "STATUS_CHANGE"
  | "CANCEL"
  | "DEACTIVATE";

export interface ActivityLogInput {
  userId?: number | null;
  actorName: string;
  actorRole: string;
  moduleCode: ActivityModuleCode;
  action: ActivityActionCode;
  entityRef: string;
  description: string;
}

/**
 * Mencatat audit trail aktivitas ke tabel `activity_logs`.
 * Dapat dijalankan di dalam `prisma.$transaction` (dengan `tx`) maupun berdiri sendiri.
 */
export async function recordActivityLog(
  input: ActivityLogInput,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return tx.activityLog.create({
    data: {
      user_id: input.userId ?? null,
      actor_name: input.actorName.slice(0, 120),
      actor_role: input.actorRole.slice(0, 50),
      module_code: input.moduleCode,
      action: input.action,
      entity_ref: input.entityRef.slice(0, 60),
      description: input.description.slice(0, 500),
    },
  });
}

