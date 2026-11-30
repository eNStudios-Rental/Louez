import { redirect } from "next/navigation";

import { getCurrentStore, hasPermission } from "@/lib/store-context";

import { InventoryAuditCreateForm } from "./inventory-audit-create-form";

export default async function NewInventoryAuditPage() {
  const store = await getCurrentStore();
  if (!store) {
    redirect("/onboarding");
  }
  if (!hasPermission(store.role, "write")) {
    redirect("/dashboard/inventory-audits");
  }

  return <InventoryAuditCreateForm />;
}
