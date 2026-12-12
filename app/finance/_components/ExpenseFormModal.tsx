"use client";

import React, { useEffect, useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import {
  FinanceExpenseItem,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
} from "@/lib/api/finance";
import { toDecimalString } from "@/lib/money";
import { extractErrorMessage, formatExpenseCategoryLabel, getTodayWib } from "./utils";

interface ExpenseFormModalProps {
  open: boolean;
  editingExpense: FinanceExpenseItem | null;
  onClose: () => void;
}

function ExpenseFormModalBody({
  open,
  editingExpense,
  onClose,
}: ExpenseFormModalProps) {
  const { showToast } = useToast();
  const createMutation = useCreateExpenseMutation();
  const updateMutation = useUpdateExpenseMutation();

  const [category, setCategory] = useState<string>(
    editingExpense ? formatExpenseCategoryLabel(editingExpense.category) : "Operasional",
  );
  const [expenseDate, setExpenseDate] = useState<string>(
    editingExpense ? editingExpense.expense_date.slice(0, 10) : "",
  );
  const [description, setDescription] = useState<string>(editingExpense?.description ?? "");
  const [amount, setAmount] = useState<string>(
    editingExpense ? String(Number(editingExpense.amount)) : "",
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (editingExpense) return;
    const id = window.setTimeout(() => {
      setExpenseDate((prev) => prev || getTodayWib());
    }, 0);
    return () => window.clearTimeout(id);
  }, [editingExpense]);

  const isSaving = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const numeric = Number(amount);
    if (description.trim().length < 3) {
      setFormError("Deskripsi biaya minimal 3 karakter.");
      return;
    }
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setFormError("Nominal biaya harus lebih dari 0.");
      return;
    }

    const effectiveDate = expenseDate || getTodayWib();
    const payload = {
      category,
      expense_date: effectiveDate
        ? effectiveDate === getTodayWib() && !editingExpense
          ? new Date().toISOString()
          : `${effectiveDate}T12:00:00+07:00`
        : undefined,
      description: description.trim(),
      amount: toDecimalString(numeric),
    };

    try {
      if (editingExpense) {
        await updateMutation.mutateAsync({
          expenseId: editingExpense.expense_id,
          payload,
        });
        showToast("Data biaya berhasil diperbarui");
      } else {
        await createMutation.mutateAsync(payload);
        showToast("Biaya berhasil dicatat");
      }
      onClose();
    } catch (err) {
      setFormError(extractErrorMessage(err, "Gagal menyimpan biaya."));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExpense ? "Edit Biaya Operasional" : "Catat Biaya Operasional"}
      size="md"
      preventClose={isSaving}
    >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Kategori Biaya" required>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Operasional">Operasional</option>
                <option value="Kemasan">Kemasan</option>
                <option value="Lain">Lain</option>
              </select>
            </FormField>

            <FormField label="Tanggal Biaya" required>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </FormField>
          </div>

          <FormField label="Deskripsi" required>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Pembelian gas LPG produksi"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              minLength={3}
              required
            />
          </FormField>

          <FormField label="Nominal (Rp)" required>
            <input
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Contoh: 150000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              required
            />
          </FormField>

          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {formError}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
            <LoadingButton
              variant="secondary"
              onClick={onClose}
              disabled={isSaving}
              className="w-full sm:w-auto"
            >
              Batal
            </LoadingButton>
            <LoadingButton
              type="submit"
              variant="primary"
              loading={isSaving}
              loadingText="Menyimpan..."
              className="w-full sm:w-auto"
            >
              {editingExpense ? "Simpan Perubahan" : "Simpan Biaya"}
            </LoadingButton>
          </div>
        </form>
    </Modal>
  );
}

export function ExpenseFormModal(props: ExpenseFormModalProps) {
  if (!props.open) return null;
  const key = props.editingExpense ? `edit-${props.editingExpense.expense_id}` : "create-expense";
  return <ExpenseFormModalBody key={key} {...props} />;
}
