export const formatInventoryAuditScheduledDate = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(`${date}T00:00:00`));

export const formatInventoryAuditDateTime = (date: Date, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);

export function mergeInventoryAuditSelections<T extends { id: string }>(
  current: readonly T[],
  incoming: readonly T[],
): T[] {
  const productsById = new Map(current.map((product) => [product.id, product]));
  for (const product of incoming) productsById.set(product.id, product);
  return [...productsById.values()];
}

export function partitionInventoryAuditProducts<
  T extends { records: readonly { checkedAt: Date | null }[] },
>(products: readonly T[]) {
  const unchecked: T[] = [];
  const checked: T[] = [];

  for (const product of products) {
    if (
      product.records.length > 0 &&
      product.records.every((record) => record.checkedAt !== null)
    ) {
      checked.push(product);
    } else {
      unchecked.push(product);
    }
  }

  return { unchecked, checked };
}

export function findInventoryAuditRecordMatches<
  T extends {
    id: string;
    records: readonly {
      id: string;
      referenceNumber: string | null;
      serialNumber: string | null;
    }[];
  },
>(products: readonly T[], identifier: string) {
  const normalizedIdentifier = identifier.trim();
  if (!normalizedIdentifier) return [];

  return products.flatMap((product) =>
    product.records
      .filter(
        (record) =>
          record.referenceNumber === normalizedIdentifier ||
          record.serialNumber === normalizedIdentifier,
      )
      .map((record) => ({ productId: product.id, recordId: record.id })),
  );
}
