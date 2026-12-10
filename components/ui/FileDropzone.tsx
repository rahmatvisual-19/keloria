"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { FileText, Image as ImageIcon, UploadCloud, X } from "lucide-react";

interface FileDropzoneProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  accept?: string;
  maxSizeBytes?: number;
  allowedExtensions?: string[];
  error?: string | null;
  onError?: (message: string | null) => void;
  disabled?: boolean;
  hint?: string;
}

const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const DEFAULT_EXTENSIONS = [".jpg", ".jpeg", ".png", ".pdf"];

export function FileDropzone({
  file,
  onFileChange,
  accept = ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf",
  maxSizeBytes = DEFAULT_MAX_BYTES,
  allowedExtensions = DEFAULT_EXTENSIONS,
  error,
  onError,
  disabled = false,
  hint = "Format .jpg, .jpeg, .png, atau .pdf (maks. 2 MB)",
}: FileDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const previewUrl = useMemo(() => {
    if (!file || !file.type.startsWith("image/")) return null;
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const validateAndSelect = (selected: File | null) => {
    if (!selected) return;
    const lowerName = selected.name.toLowerCase();
    const validExt = allowedExtensions.some((ext) => lowerName.endsWith(ext.toLowerCase()));
    if (!validExt) {
      onError?.(`Format file tidak didukung. Gunakan ${allowedExtensions.join(", ")}.`);
      return;
    }
    if (selected.size > maxSizeBytes) {
      const maxMb = (maxSizeBytes / (1024 * 1024)).toFixed(0);
      onError?.(`Ukuran file terlalu besar. Maksimal ${maxMb} MB.`);
      return;
    }
    onError?.(null);
    onFileChange(selected);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0] ?? null;
    validateAndSelect(dropped);
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragging(false);
        }}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed p-4 transition-colors ${
          disabled
            ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60"
            : dragging
              ? "border-emerald-700 bg-emerald-50/70"
              : error
                ? "border-red-300 bg-red-50/30"
                : "border-slate-300 bg-slate-50/60 hover:border-emerald-600 hover:bg-emerald-50/30"
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={(e) => {
            validateAndSelect(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
          className="sr-only"
        />

        {file ? (
          <div className="flex items-center gap-3">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt={file.name}
                className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-emerald-800">
                {file.type.startsWith("image/") ? (
                  <ImageIcon className="h-6 w-6" />
                ) : (
                  <FileText className="h-6 w-6" />
                )}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{file.name}</p>
              <p className="text-xs text-slate-500 tabular-nums">{formatSize(file.size)}</p>
              <label
                htmlFor={inputId}
                className="mt-1 inline-block cursor-pointer text-xs font-medium text-emerald-800 hover:underline"
              >
                Ganti file
              </label>
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onFileChange(null);
                onError?.(null);
              }}
              aria-label="Hapus file terpilih"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <label
            htmlFor={inputId}
            className={`flex flex-col items-center justify-center py-2 text-center ${
              disabled ? "cursor-not-allowed" : "cursor-pointer"
            }`}
          >
            <UploadCloud className="h-7 w-7 text-emerald-800" />
            <p className="mt-2 text-xs font-medium text-slate-700">
              Seret &amp; lepas file di sini, atau{" "}
              <span className="font-semibold text-emerald-800 underline">pilih dari perangkat</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
          </label>
        )}
      </div>

      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
