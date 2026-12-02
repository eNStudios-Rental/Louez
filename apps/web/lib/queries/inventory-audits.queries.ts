import { orpc } from "@/lib/orpc/react";

export const inventoryAuditsQueries = {
  list: () => orpc.dashboard.inventoryAudits.list.queryOptions(),
  members: () => orpc.dashboard.inventoryAudits.members.queryOptions(),
  detail: (auditId: string) =>
    orpc.dashboard.inventoryAudits.detail.queryOptions({
      input: { auditId },
    }),
  searchProducts: (query: string) =>
    orpc.dashboard.inventoryAudits.searchProducts.queryOptions({
      input: { query },
    }),
  allProducts: () => orpc.dashboard.inventoryAudits.allProducts.queryOptions(),
  categoryProducts: (categoryId: string) =>
    orpc.dashboard.inventoryAudits.categoryProducts.queryOptions({
      input: { categoryId },
    }),
  create: () => orpc.dashboard.inventoryAudits.create.mutationOptions(),
  start: () => orpc.dashboard.inventoryAudits.start.mutationOptions(),
  updateRecord: () => orpc.dashboard.inventoryAudits.updateRecord.mutationOptions(),
  complete: () => orpc.dashboard.inventoryAudits.complete.mutationOptions(),
  remove: () => orpc.dashboard.inventoryAudits.remove.mutationOptions(),
};
