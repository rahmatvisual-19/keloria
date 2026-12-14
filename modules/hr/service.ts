import { PayrollPaymentType, Prisma } from "@prisma/client";
import { recordActivityLog } from "@/lib/activity-log";
import { hashPassword } from "@/lib/auth";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/errors";
import { addMoney, toDecimalString } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { RoleName } from "@/lib/types/domain";
import {
  assertNoDuplicatePayrollPeriod,
  assertPayrollImmutable,
  computePayrollNet,
  isPayrollPeriodUniqueType,
  normalizePayrollType,
  resolveEmployeeCreationPolicy,
  sanitizeEmployeeForRole,
} from "./rules";
import {
  CreateEmployeeInput,
  CreatePayrollInput,
  ListEmployeesQuery,
  ListPayrollsQuery,
  UpdateEmployeeNonSensitiveInput,
} from "./schema";

export interface HrActorMeta {
  user_id: number;
  full_name: string;
  role_name: RoleName;
}

const EMPLOYEE_SELECT = {
  user_id: true,
  role_id: true,
  full_name: true,
  phone: true,
  employment_type: true,
  pay_scheme: true,
  base_salary: true,
  start_date: true,
  end_date: true,
  username: true,
  status: true,
  last_login: true,
  role: { select: { role_name: true } },
} satisfies Prisma.UserSelect;

function formatDateKey(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

function parseOptionalDate(value?: string | null): Date | null {
  if (!value) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

function serializeEmployee<
  T extends {
    base_salary: Prisma.Decimal;
    start_date: Date | null;
    end_date: Date | null;
    role: { role_name: string };
  },
>(row: T, viewerRole: RoleName) {
  const sanitized = sanitizeEmployeeForRole(row, viewerRole);
  return {
    ...sanitized,
    start_date: formatDateKey(row.start_date),
    end_date: formatDateKey(row.end_date),
    role_name: row.role.role_name,
  };
}

export async function listEmployeesService(query: ListEmployeesQuery, viewerRole: RoleName) {
  const where: Prisma.UserWhereInput = {
    ...(query.employment_type ? { employment_type: query.employment_type } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { full_name: { contains: query.search, mode: "insensitive" } },
            { phone: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: EMPLOYEE_SELECT,
      orderBy: { user_id: "asc" },
      skip,
      take: query.limit,
    }),
    prisma.user.count({ where }),
  ]);

  const items = rows.map((row) => serializeEmployee(row, viewerRole));

  return { items, total, page: query.page, limit: query.limit };
}

/**
 * Tambah pegawai/pengguna baru dari modul HR:
 * - Owner: bebas memilih 4 role & mengisi base_salary.
 * - Manager/SDM (delegasi terbatas): hanya role Pegawai / Anak PKL, base_salary otomatis 0.00.
 */
export async function createEmployeeService(
  input: CreateEmployeeInput,
  actorRole: RoleName,
  actor?: HrActorMeta,
) {
  const { base_salary } = resolveEmployeeCreationPolicy({
    actorRole,
    targetRole: input.role_name,
    employmentType: input.employment_type,
    requestedBaseSalary: input.base_salary,
  });

  const role = await prisma.role.findUnique({ where: { role_name: input.role_name } });
  if (!role) throw new BadRequestError("Role tidak ditemukan.");

  const existingUsername = await prisma.user.findUnique({
    where: { username: input.username },
    select: { user_id: true },
  });
  if (existingUsername) {
    throw new ConflictError(`Username '${input.username}' sudah digunakan.`);
  }

  const passwordHash = await hashPassword(input.password);
  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        role_id: role.role_id,
        full_name: input.full_name,
        phone: input.phone ?? null,
        employment_type: input.employment_type,
        pay_scheme: input.pay_scheme,
        base_salary,
        start_date: parseOptionalDate(input.start_date),
        end_date: parseOptionalDate(input.end_date),
        username: input.username,
        password_hash: passwordHash,
        status: "Aktif",
      },
      select: EMPLOYEE_SELECT,
    });

    if (actor) {
      await recordActivityLog(
        {
          userId: actor.user_id,
          actorName: actor.full_name,
          actorRole: actor.role_name,
          moduleCode: "HR",
          action: "CREATE",
          entityRef: user.username,
          description: `Menambahkan pekerja baru ${user.full_name} (${user.role.role_name}).`,
        },
        tx,
      );
    }

    return user;
  });

  return serializeEmployee(created, actorRole);
}

/**
 * Edit data pekerja non-sensitif (Owner & Manager/SDM).
 * Tidak dapat mengubah role, username, password, status, atau base_salary.
 */
export async function updateEmployeeNonSensitiveService(
  userId: number,
  input: UpdateEmployeeNonSensitiveInput,
  viewerRole: RoleName,
  actor?: HrActorMeta,
) {
  const existing = await prisma.user.findUnique({
    where: { user_id: userId },
    include: { role: true },
  });
  if (!existing) throw new NotFoundError("Data pekerja tidak ditemukan.");

  const nextEmployment = input.employment_type ?? existing.employment_type;
  if (existing.role.role_name === "Anak PKL" && nextEmployment !== "PKL") {
    throw new BadRequestError("Untuk role Anak PKL, tipe pekerja wajib 'PKL'.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { user_id: userId },
      data: {
        ...(input.full_name !== undefined ? { full_name: input.full_name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.employment_type !== undefined ? { employment_type: input.employment_type } : {}),
        ...(input.pay_scheme !== undefined ? { pay_scheme: input.pay_scheme } : {}),
        ...(input.start_date !== undefined ? { start_date: parseOptionalDate(input.start_date) } : {}),
        ...(input.end_date !== undefined ? { end_date: parseOptionalDate(input.end_date) } : {}),
      },
      select: EMPLOYEE_SELECT,
    });

    if (actor) {
      await recordActivityLog(
        {
          userId: actor.user_id,
          actorName: actor.full_name,
          actorRole: actor.role_name,
          moduleCode: "HR",
          action: "UPDATE",
          entityRef: user.username,
          description: `Memperbarui data pekerja ${user.full_name}.`,
        },
        tx,
      );
    }

    return user;
  });

  return serializeEmployee(updated, viewerRole);
}

export async function listPayrollsService(query: ListPayrollsQuery) {
  const where: Prisma.PayrollWhereInput = {
    ...(query.user_id ? { user_id: query.user_id } : {}),
    ...(query.period_label
      ? { period_label: { contains: query.period_label, mode: "insensitive" } }
      : {}),
    ...(query.payment_type
      ? { payment_type: normalizePayrollType(query.payment_type) as PayrollPaymentType }
      : {}),
    ...(query.date_from || query.date_to
      ? {
          payment_date: {
            ...(query.date_from ? { gte: new Date(query.date_from) } : {}),
            ...(query.date_to ? { lte: new Date(query.date_to) } : {}),
          },
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [rows, total, allMatching] = await prisma.$transaction([
    prisma.payroll.findMany({
      where,
      include: {
        employee: { select: { user_id: true, full_name: true, employment_type: true } },
        recorder: { select: { user_id: true, full_name: true } },
      },
      orderBy: [{ payment_date: "desc" }, { created_at: "desc" }],
      skip,
      take: query.limit,
    }),
    prisma.payroll.count({ where }),
    prisma.payroll.findMany({
      where,
      select: { gross_amount: true, kasbon_deduction: true, net_amount: true },
    }),
  ]);

  const totals = allMatching.reduce(
    (acc, r) => ({
      total_gross: addMoney(acc.total_gross, r.gross_amount.toString()),
      total_kasbon: addMoney(acc.total_kasbon, r.kasbon_deduction.toString()),
      total_net: addMoney(acc.total_net, r.net_amount.toString()),
    }),
    { total_gross: "0.00", total_kasbon: "0.00", total_net: "0.00" },
  );

  return {
    items: rows.map((r) => ({
      ...r,
      gross_amount: toDecimalString(r.gross_amount.toString()),
      kasbon_deduction: toDecimalString(r.kasbon_deduction.toString()),
      net_amount: toDecimalString(r.net_amount.toString()),
    })),
    totals,
    total,
    page: query.page,
    limit: query.limit,
  };
}

export async function createPayrollService(
  input: CreatePayrollInput,
  actorUserId: number,
  actor?: HrActorMeta,
) {
  const employee = await prisma.user.findUnique({
    where: { user_id: input.user_id },
    select: { user_id: true, full_name: true },
  });
  if (!employee) throw new NotFoundError("Pekerja tidak ditemukan.");

  const paymentType = normalizePayrollType(input.payment_type);
  const effectiveKasbon = paymentType === "Kasbon" ? 0 : input.kasbon_deduction;
  const calc = computePayrollNet(input.gross_amount, effectiveKasbon);
  const normalizedPeriodLabel = input.period_label?.trim() || null;

  const saved = await prisma.$transaction(async (tx) => {
    if (isPayrollPeriodUniqueType(paymentType) && normalizedPeriodLabel) {
      const existingSamePeriod = await tx.payroll.findFirst({
        where: {
          user_id: input.user_id,
          payment_type: paymentType,
          period_label: { equals: normalizedPeriodLabel, mode: "insensitive" },
        },
        select: { payroll_id: true },
      });

      assertNoDuplicatePayrollPeriod({
        exists: Boolean(existingSamePeriod),
        employeeName: employee.full_name,
        paymentType,
        periodLabel: normalizedPeriodLabel,
      });
    }

    const row = await tx.payroll.create({
      data: {
        user_id: input.user_id,
        recorded_by: actorUserId,
        payment_date: input.payment_date ? new Date(input.payment_date) : new Date(),
        payment_type: paymentType,
        gross_amount: calc.gross_amount,
        kasbon_deduction: calc.kasbon_deduction,
        net_amount: calc.net_amount,
        period_label: normalizedPeriodLabel,
        notes: input.notes ?? null,
      },
      include: {
        employee: { select: { user_id: true, full_name: true } },
      },
    });

    if (actor) {
      await recordActivityLog(
        {
          userId: actor.user_id,
          actorName: actor.full_name,
          actorRole: actor.role_name,
          moduleCode: "HR",
          action: "CREATE",
          entityRef: `PAY-${row.payroll_id}`,
          description: `Mencatat ${input.payment_type} (${input.period_label ?? "-"}) untuk ${employee.full_name} sebesar Rp ${calc.net_amount}.`,
        },
        tx,
      );
    }

    return row;
  });

  return {
    ...saved,
    gross_amount: toDecimalString(saved.gross_amount.toString()),
    kasbon_deduction: toDecimalString(saved.kasbon_deduction.toString()),
    net_amount: toDecimalString(saved.net_amount.toString()),
  };
}

export async function deletePayrollService(_payrollId: number, _actor?: HrActorMeta) {
  void _payrollId;
  void _actor;
  assertPayrollImmutable();
}
