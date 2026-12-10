"use client";

import React from "react";
import { Loader2 } from "lucide-react";

export type LoadingButtonVariant = "primary" | "secondary" | "danger" | "amber" | "ghost";
export type LoadingButtonSize = "sm" | "md";

interface LoadingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  variant?: LoadingButtonVariant;
  size?: LoadingButtonSize;
  icon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<LoadingButtonVariant, string> = {
  primary: "bg-emerald-900 text-white hover:bg-emerald-800 border border-transparent",
  secondary: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
  danger: "bg-red-600 text-white hover:bg-red-700 border border-transparent",
  amber: "bg-amber-600 text-white hover:bg-amber-700 border border-transparent",
  ghost: "text-slate-700 hover:bg-slate-100 border border-transparent",
};

const SIZE_CLASSES: Record<LoadingButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs rounded-lg gap-1.5",
  md: "px-4 py-2 text-sm rounded-lg gap-2",
};

export function LoadingButton({
  loading = false,
  loadingText,
  variant = "primary",
  size = "md",
  icon,
  disabled,
  className = "",
  type = "button",
  children,
  ...rest
}: LoadingButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
      ) : icon ? (
        <span className="shrink-0">{icon}</span>
      ) : null}
      <span>{loading && loadingText ? loadingText : children}</span>
    </button>
  );
}
