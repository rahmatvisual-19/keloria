"use client";

import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { LoadingButton } from "./LoadingButton";

interface QueryErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retrying?: boolean;
  onBack?: () => void;
  backLabel?: string;
}

export function QueryErrorState({
  title = "Gagal memuat data",
  message = "Terjadi kendala saat mengambil data dari server. Silakan coba lagi.",
  onRetry,
  retrying = false,
  onBack,
  backLabel = "Kembali",
}: QueryErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/40 px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">{message}</p>
      {(onRetry || onBack) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {onBack && (
            <LoadingButton variant="secondary" size="sm" onClick={onBack}>
              {backLabel}
            </LoadingButton>
          )}
          {onRetry && (
            <LoadingButton
              variant="primary"
              size="sm"
              loading={retrying}
              loadingText="Memuat ulang..."
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={onRetry}
            >
              Coba Lagi
            </LoadingButton>
          )}
        </div>
      )}
    </div>
  );
}
