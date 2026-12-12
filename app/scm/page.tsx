"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { AppLayout } from "@/components/layouts/AppLayout";
import { useAuthSession } from "@/components/providers/AuthSessionProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import { QueryErrorState } from "@/components/ui/QueryErrorState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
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

type ScmTab = "kanban" | "bom" | "stock" | "master";

function ScmPageContent() {
  const { can } = useAuthSession();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab: ScmTab =
    tabParam === "bom" || tabParam === "stock" || tabParam === "master" ? tabParam : "kanban";

  const canViewScm = can("SCM", "view");
  const canCreateScm = can("SCM", "create");
  const canEditScm = can("SCM", "edit");
  const canDeleteScm = can("SCM", "delete");
  const canViewSales = can("SALES", "view");

  const [activeTab, setActiveTab] = useState<ScmTab>(initialTab);
  const [bomTargetOrderId, setBomTargetOrderId] = useState<number | null>(null);

  const scmOrdersQuery = useScmOrdersQuery(canViewScm);
  const materialsQuery = useMaterialsQuery(canViewScm, true);
  const suppliersQuery = useSuppliersQuery(canViewScm, true);
  const stockAlertsQuery = useStockAlertsQuery(canViewScm);

  const orders = useMemo(() => scmOrdersQuery.data ?? [], [scmOrdersQuery.data]);
  const materials = useMemo(() => materialsQuery.data ?? [], [materialsQuery.data]);
  const suppliers = useMemo(() => suppliersQuery.data ?? [], [suppliersQuery.data]);
  const activeSuppliers = useMemo(() => suppliers.filter((s) => s.is_active), [suppliers]);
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

      <Tabs
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: "kanban", label: "Papan Produksi & Logistik" },
          { id: "bom", label: "Kalkulator BOM & PO Supplier" },
          { id: "stock", label: "Stok Online & Alert", badgeCount: alertCount },
          { id: "master", label: "Bahan Baku & Supplier" },
        ]}
      />

      {activeTab === "kanban" && (
        <KanbanTab
          orders={orders}
          isLoading={scmOrdersQuery.isLoading}
          isError={scmOrdersQuery.isError}
          isFetching={scmOrdersQuery.isFetching}
          onRetry={() => void scmOrdersQuery.refetch()}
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
          suppliers={activeSuppliers}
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
          <TableSkeleton rows={6} columns={4} showToolbar />
        ) : materialsQuery.isError || suppliersQuery.isError ? (
          <QueryErrorState
            title="Gagal memuat master SCM"
            message="Tidak dapat mengambil daftar bahan baku atau supplier dari server."
            onRetry={() => {
              void materialsQuery.refetch();
              void suppliersQuery.refetch();
            }}
            retrying={materialsQuery.isFetching || suppliersQuery.isFetching}
          />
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

export default function ScmPage() {
  return (
    <Suspense fallback={null}>
      <ScmPageContent />
    </Suspense>
  );
}
