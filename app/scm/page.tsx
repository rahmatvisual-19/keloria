"use client";

import React, { useMemo, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { AppLayout } from "@/components/layouts/AppLayout";
import { useAuthSession } from "@/components/providers/AuthSessionProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  useMaterialsQuery,
  useScmOrdersQuery,
  useStockAlertsQuery,
  useSuppliersQuery,
} from "@/lib/api/scm";
import { BomPoTab } from "./_components/BomPoTab";
import { KanbanTab } from "./_components/KanbanTab";
import { MasterTab } from "./_components/MasterTab";
import { StockTab } from "./_components/StockTab";
import { TableLoadingState } from "./_components/utils";

type ScmTab = "kanban" | "bom" | "stock" | "master";

export default function ScmPage() {
  const { can } = useAuthSession();

  const canViewScm = can("SCM", "view");
  const canCreateScm = can("SCM", "create");
  const canEditScm = can("SCM", "edit");
  const canDeleteScm = can("SCM", "delete");
  const canViewSales = can("SALES", "view");

  const [activeTab, setActiveTab] = useState<ScmTab>("kanban");
  const [bomTargetOrderId, setBomTargetOrderId] = useState<number | null>(null);

  const scmOrdersQuery = useScmOrdersQuery(canViewScm);
  const materialsQuery = useMaterialsQuery(canViewScm);
  const suppliersQuery = useSuppliersQuery(canViewScm);
  const stockAlertsQuery = useStockAlertsQuery(canViewScm);

  const orders = useMemo(() => scmOrdersQuery.data ?? [], [scmOrdersQuery.data]);
  const materials = useMemo(() => materialsQuery.data ?? [], [materialsQuery.data]);
  const suppliers = useMemo(() => suppliersQuery.data ?? [], [suppliersQuery.data]);
  const alertCount = stockAlertsQuery.data?.count ?? 0;

  if (!canViewScm) {
    return (
      <AppLayout>
        <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-slate-200 bg-white px-8 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Akses Ditolak (403)</h1>
          <p className="mt-2 text-sm text-slate-600">
            Anda tidak memiliki izin melihat modul Supply Chain Management (SCM). Hubungi Owner bila
            memerlukan akses.
          </p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageHeader
        title="Supply Chain Management (SCM)"
        description="Papan status produksi & logistik, kalkulator kebutuhan bahan (BOM), PO supplier, dan pengelolaan stok online."
      />

      <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { id: "kanban", label: "Papan Produksi & Logistik" },
            { id: "bom", label: "Kalkulator BOM & PO Supplier" },
            { id: "stock", label: `Stok Online & Alert (${alertCount})` },
            { id: "master", label: "Bahan Baku & Supplier" },
          ] as { id: ScmTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? "bg-emerald-900 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "kanban" && (
        <KanbanTab
          orders={orders}
          isLoading={scmOrdersQuery.isLoading}
          canEditScm={canEditScm}
          onGoToBomPo={(orderId) => {
            setBomTargetOrderId(orderId);
            setActiveTab("bom");
          }}
        />
      )}

      {activeTab === "bom" && (
        <BomPoTab
          orders={orders}
          suppliers={suppliers}
          canCreateScm={canCreateScm}
          canEditScm={canEditScm}
          initialOrderId={bomTargetOrderId}
        />
      )}

      {activeTab === "stock" && (
        <StockTab canViewSales={canViewSales} canEditScm={canEditScm} />
      )}

      {activeTab === "master" &&
        (materialsQuery.isLoading || suppliersQuery.isLoading ? (
          <TableLoadingState rows={6} />
        ) : (
          <MasterTab
            materials={materials}
            suppliers={suppliers}
            canCreateScm={canCreateScm}
            canEditScm={canEditScm}
            canDeleteScm={canDeleteScm}
          />
        ))}
    </AppLayout>
  );
}
