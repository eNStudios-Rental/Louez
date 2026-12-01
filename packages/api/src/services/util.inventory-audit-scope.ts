import { getCategoryDisplayPath, type CategoryHierarchyEntry } from "./category-hierarchy";

export interface InventoryAuditScopeProduct {
  id: string;
  name: string;
}

export interface InventoryAuditScopeGroup {
  id: string | null;
  name: string | null;
  products: InventoryAuditScopeProduct[];
}

function getDeepestAssignedCategoryIds(
  assignedCategoryIds: readonly string[],
  categoriesById: ReadonlyMap<string, CategoryHierarchyEntry>,
): string[] {
  const assignedIds = new Set(assignedCategoryIds);

  return [...assignedIds].filter((categoryId) => {
    for (const candidateId of assignedIds) {
      if (candidateId === categoryId) continue;

      let parentId = categoriesById.get(candidateId)?.parentId ?? null;
      const visited = new Set<string>([candidateId]);
      while (parentId && !visited.has(parentId)) {
        if (parentId === categoryId) return false;
        visited.add(parentId);
        parentId = categoriesById.get(parentId)?.parentId ?? null;
      }
    }

    return true;
  });
}

export function buildInventoryAuditScopeGroups(
  products: readonly InventoryAuditScopeProduct[],
  categories: readonly CategoryHierarchyEntry[],
  assignments: readonly { productId: string; categoryId: string }[],
): InventoryAuditScopeGroup[] {
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const categoryIdsByProduct = new Map<string, Set<string>>();

  for (const assignment of assignments) {
    if (!categoriesById.has(assignment.categoryId)) continue;
    const categoryIds = categoryIdsByProduct.get(assignment.productId) ?? new Set<string>();
    categoryIds.add(assignment.categoryId);
    categoryIdsByProduct.set(assignment.productId, categoryIds);
  }

  const groups = new Map<string, InventoryAuditScopeGroup>();
  const addProduct = (
    groupId: string,
    groupName: string | null,
    product: InventoryAuditScopeProduct,
  ) => {
    const group = groups.get(groupId) ?? { id: groupId || null, name: groupName, products: [] };
    if (!group.products.some((existing) => existing.id === product.id)) {
      group.products.push(product);
    }
    groups.set(groupId, group);
  };

  for (const product of products) {
    const assignedCategoryIds = [...(categoryIdsByProduct.get(product.id) ?? [])];
    const leafCategoryIds = getDeepestAssignedCategoryIds(assignedCategoryIds, categoriesById);

    if (leafCategoryIds.length === 0) {
      addProduct("", null, product);
      continue;
    }

    for (const categoryId of leafCategoryIds) {
      const path = getCategoryDisplayPath(categoryId, categoriesById);
      if (path) addProduct(categoryId, path, product);
    }
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      products: [...group.products].sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}
