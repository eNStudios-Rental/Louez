import { redirect } from "next/navigation";

import { getCurrentStore, hasPermission } from "@/lib/store-context";

import { InventoryAuditDetail } from "./inventory-audit-detail";

interface InventoryAuditPageProps {
  params: Promise<{ id: string }>;
}

export default async function InventoryAuditPage({ params }: InventoryAuditPageProps) {
  const store = await getCurrentStore();
  if (!store) {
    redirect("/onboarding");
  }

  const { id } = await params;

  return (
    <InventoryAuditDetail
      auditId={id}
      canWrite={hasPermission(store.role, "write")}
      canDelete={store.role === "owner" || store.role === "admin"}
    />
  );
}
