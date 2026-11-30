export type InventoryAuditStockKind = "returnable" | "consumable" | "untracked";

export interface InventoryAuditUnitSeed {
  id: string;
  identifier: string;
  serialNumber: string | null;
}

export interface InventoryAuditProductSeed {
  id: string;
  quantity: number;
  stockKind: InventoryAuditStockKind;
  trackUnits: boolean;
  units: InventoryAuditUnitSeed[];
}

export interface InventoryAuditRecordSeed {
  productUnitId: string | null;
  recordNumber: number;
  referenceNumber: string | null;
  serialNumber: string | null;
}

export const canUpdateInventoryAuditRecord = (
  checkedAt: Date | null,
  hasContentChanges: boolean,
  checked?: boolean,
): boolean => checkedAt === null || (!hasContentChanges && checked === false);

export const mergeInventoryAuditProducts = <T extends { id: string }>(
  directlySelected: T[],
  categoryProducts: T[],
): T[] => {
  const productsById = new Map(directlySelected.map((product) => [product.id, product]));
  for (const product of categoryProducts) {
    productsById.set(product.id, product);
  }
  return [...productsById.values()];
};

export const buildInventoryAuditRecordSeeds = (
  product: InventoryAuditProductSeed,
): InventoryAuditRecordSeed[] => {
  if (product.stockKind === "returnable" && product.trackUnits) {
    return product.units.map((unit, index) => ({
      productUnitId: unit.id,
      recordNumber: index + 1,
      referenceNumber: unit.identifier,
      serialNumber: unit.serialNumber,
    }));
  }

  const count = product.stockKind === "returnable" ? Math.max(0, product.quantity) : 1;
  return Array.from({ length: count }, (_, index) => ({
    productUnitId: null,
    recordNumber: index + 1,
    referenceNumber: null,
    serialNumber: null,
  }));
};
