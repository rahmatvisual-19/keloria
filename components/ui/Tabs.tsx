"use client";

import React from "react";

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badgeCount?: number;
  hidden?: boolean;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  className = "",
}: TabsProps<T>) {
  const visibleItems = items.filter((item) => !item.hidden);

  return (
    <div
      role="tablist"
      className={`no-scrollbar mb-5 flex gap-2 overflow-x-auto border-b border-slate-200 pb-3 ${className}`}
    >
      {visibleItems.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              active
                ? "bg-emerald-900 text-white shadow-xs"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {item.icon && <span className="shrink-0">{item.icon}</span>}
            <span>{item.label}</span>
            {item.badgeCount !== undefined && item.badgeCount > 0 && (
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  active ? "bg-amber-400 text-slate-950" : "bg-amber-100 text-amber-800"
                }`}
              >
                {item.badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
