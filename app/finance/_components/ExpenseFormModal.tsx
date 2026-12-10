"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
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
  editingExpense,
  onClose,
}: Omit<ExpenseFormModalProps, "open">) {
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
      expense_date: effectiveDate ? `${effectiveDate}T12:00:00+07:00` : undefined,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            {editingExpense ? "Edit Biaya Operasional" : "Catat Biaya Operasional"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Kategori Biaya" required>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Operasional">Operasional</option>
                <option value="Kemasan">Kemasan</option>
                <option value="Ongkir">Ongkir</option>
                <option value="Pembelian Supplier">Pembelian Supplier</option>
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

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {isSaving ? "Menyimpan..." : editingExpense ? "Simpan Perubahan" : "Simpan Biaya"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ExpenseFormModal(props: ExpenseFormModalProps) {
  if (!props.open) return null;
  const key = props.editingExpense ? `edit-${props.editingExpense.expense_id}` : "create-expense";
  return <ExpenseFormModalBody key={key} {...props} />;
}
