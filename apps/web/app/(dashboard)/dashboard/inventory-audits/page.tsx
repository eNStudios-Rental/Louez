import { redirect } from "next/navigation";

import { getCurrentStore, hasPermission } from "@/lib/store-context";

import { InventoryAuditsList } from "./inventory-audits-list";

export default async function InventoryAuditsPage() {
  const store = await getCurrentStore();
  if (!store) {
    redirect("/onboarding");
  }

  return <InventoryAuditsList canWrite={hasPermission(store.role, "write")} />;
}
