import { and, asc, desc, eq, inArray, like, or } from "drizzle-orm";
import { nanoid } from "nanoid";

import {
  categories,
  db,
  inventoryAuditAssignees,
  inventoryAuditCategories,
  inventoryAuditProductSnapshots,
  inventoryAuditProducts,
  inventoryAuditRecords,
  inventoryAudits,
  productCategories,
  products,
  productUnits,
  storeMembers,
  users,
} from "@louez/db";
import { ORPCError } from "@orpc/server";

import { isOwnedImageUrl } from "@louez/validations";

import {
  buildInventoryAuditRecordSeeds,
  canUpdateInventoryAuditRecord,
  hasInventoryAuditRecords,
  mergeInventoryAuditProducts,
  type InventoryAuditProductSeed,
} from "./util.inventory-audit-snapshot";
import { getCategoryIdsWithDescendants } from "./category-hierarchy";
import {
  buildInventoryAuditScopeGroups,
  type InventoryAuditScopeProduct,
} from "./util.inventory-audit-scope";

const escapeLikePattern = (term: string): string => term.replace(/[\\%_]/g, (char) => `\\${char}`);

type InventoryAuditProductCandidate = Omit<InventoryAuditProductSeed, "units"> & {
  name: string;
};

async function addInventoryAuditRecordAvailability(candidates: InventoryAuditProductCandidate[]) {
  const trackedProductIds = candidates
    .filter((product) => product.stockKind === "returnable" && product.trackUnits)
    .map((product) => product.id);
  const activeUnits =
    trackedProductIds.length > 0
      ? await db
          .select({
            id: productUnits.id,
            productId: productUnits.productId,
            identifier: productUnits.identifier,
            serialNumber: productUnits.serialNumber,
          })
          .from(productUnits)
          .where(
            and(
              inArray(productUnits.productId, trackedProductIds),
              eq(productUnits.lifecycleStatus, "active"),
            ),
          )
          .orderBy(asc(productUnits.productId), asc(productUnits.identifier))
      : [];
  const activeUnitsByProduct = new Map<string, typeof activeUnits>();

  for (const unit of activeUnits) {
    const units = activeUnitsByProduct.get(unit.productId) ?? [];
    units.push(unit);
    activeUnitsByProduct.set(unit.productId, units);
  }

  return candidates.map(({ name, ...product }) => ({
    id: product.id,
    name,
    hasRecords: hasInventoryAuditRecords({
      ...product,
      units: activeUnitsByProduct.get(product.id) ?? [],
    }),
  }));
}

async function getInventoryAuditScopeContext(storeId: string, productIds: string[]) {
  if (productIds.length === 0) {
    return { categories: [], assignments: [] };
  }

  const [categoryRows, primaryCategoryRows, linkedCategoryRows] = await Promise.all([
    db
      .select({ id: categories.id, parentId: categories.parentId, name: categories.name })
      .from(categories)
      .where(eq(categories.storeId, storeId)),
    db
      .select({ productId: products.id, categoryId: products.categoryId })
      .from(products)
      .where(and(eq(products.storeId, storeId), inArray(products.id, productIds))),
    db
      .select({
        productId: productCategories.productId,
        categoryId: productCategories.categoryId,
      })
      .from(productCategories)
      .innerJoin(
        products,
        and(eq(productCategories.productId, products.id), eq(products.storeId, storeId)),
      )
      .where(inArray(productCategories.productId, productIds)),
  ]);

  return {
    categories: categoryRows,
    assignments: [
      ...primaryCategoryRows.flatMap((row) =>
        row.categoryId ? [{ productId: row.productId, categoryId: row.categoryId }] : [],
      ),
      ...linkedCategoryRows,
    ],
  };
}

export async function getInventoryAudits(storeId: string) {
  const audits = await db
    .select({
      id: inventoryAudits.id,
      title: inventoryAudits.title,
      scheduledDate: inventoryAudits.scheduledDate,
      status: inventoryAudits.status,
      startedAt: inventoryAudits.startedAt,
      completedAt: inventoryAudits.completedAt,
      createdAt: inventoryAudits.createdAt,
    })
    .from(inventoryAudits)
    .where(eq(inventoryAudits.storeId, storeId))
    .orderBy(desc(inventoryAudits.scheduledDate), desc(inventoryAudits.createdAt));

  if (audits.length === 0) {
    return { audits: [] };
  }

  const auditIds = audits.map((audit) => audit.id);
  const [assignees, selectedProducts, selectedCategories] = await Promise.all([
    db
      .select({
        inventoryAuditId: inventoryAuditAssignees.inventoryAuditId,
        id: users.id,
        name: users.name,
        email: users.email,
      })
      .from(inventoryAuditAssignees)
      .innerJoin(users, eq(inventoryAuditAssignees.userId, users.id))
      .where(inArray(inventoryAuditAssignees.inventoryAuditId, auditIds)),
    db
      .select({
        inventoryAuditId: inventoryAuditProducts.inventoryAuditId,
        id: products.id,
        name: products.name,
      })
      .from(inventoryAuditProducts)
      .innerJoin(products, eq(inventoryAuditProducts.productId, products.id))
      .where(
        and(
          eq(products.storeId, storeId),
          inArray(inventoryAuditProducts.inventoryAuditId, auditIds),
        ),
      ),
    db
      .select({
        inventoryAuditId: inventoryAuditCategories.inventoryAuditId,
        id: categories.id,
        name: categories.name,
      })
      .from(inventoryAuditCategories)
      .innerJoin(categories, eq(inventoryAuditCategories.categoryId, categories.id))
      .where(
        and(
          eq(categories.storeId, storeId),
          inArray(inventoryAuditCategories.inventoryAuditId, auditIds),
        ),
      ),
  ]);

  const groupByAudit = <T extends { inventoryAuditId: string }>(rows: T[]) => {
    const grouped = new Map<string, Omit<T, "inventoryAuditId">[]>();
    for (const { inventoryAuditId, ...row } of rows) {
      const current = grouped.get(inventoryAuditId) ?? [];
      current.push(row);
      grouped.set(inventoryAuditId, current);
    }
    return grouped;
  };

  const assigneesByAudit = groupByAudit(assignees);
  const productsByAudit = groupByAudit(selectedProducts);
  const categoriesByAudit = groupByAudit(selectedCategories);
  const allProducts = [
    ...new Map(selectedProducts.map((product) => [product.id, product])).values(),
  ];
  const scopeContext = await getInventoryAuditScopeContext(
    storeId,
    allProducts.map((product) => product.id),
  );

  return {
    audits: audits.map((audit) => ({
      ...audit,
      assignees: assigneesByAudit.get(audit.id) ?? [],
      products: productsByAudit.get(audit.id) ?? [],
      categories: categoriesByAudit.get(audit.id) ?? [],
      scopeGroups: buildInventoryAuditScopeGroups(
        productsByAudit.get(audit.id) ?? [],
        scopeContext.categories,
        scopeContext.assignments,
      ),
    })),
  };
}

export async function deleteInventoryAudit(storeId: string, auditId: string) {
  return db.transaction(async (tx) => {
    const [audit] = await tx
      .select({ id: inventoryAudits.id })
      .from(inventoryAudits)
      .where(and(eq(inventoryAudits.id, auditId), eq(inventoryAudits.storeId, storeId)))
      .for("update");

    if (!audit) {
      throw new ORPCError("NOT_FOUND", { message: "errors.notFound" });
    }

    await tx
      .delete(inventoryAudits)
      .where(and(eq(inventoryAudits.id, audit.id), eq(inventoryAudits.storeId, storeId)));

    return { id: audit.id };
  });
}

export async function getInventoryAuditMembers(storeId: string) {
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
    })
    .from(storeMembers)
    .innerJoin(users, eq(storeMembers.userId, users.id))
    .where(eq(storeMembers.storeId, storeId))
    .orderBy(asc(users.name), asc(users.email));
}

export async function getInventoryAuditDetails(storeId: string, auditId: string) {
  const [audit] = await db
    .select({
      id: inventoryAudits.id,
      title: inventoryAudits.title,
      scheduledDate: inventoryAudits.scheduledDate,
      status: inventoryAudits.status,
      startedAt: inventoryAudits.startedAt,
      completedAt: inventoryAudits.completedAt,
      createdAt: inventoryAudits.createdAt,
    })
    .from(inventoryAudits)
    .where(and(eq(inventoryAudits.id, auditId), eq(inventoryAudits.storeId, storeId)))
    .limit(1);

  if (!audit) {
    throw new ORPCError("NOT_FOUND", { message: "errors.notFound" });
  }

  const [assignees, selectedCategories, selectedProducts, productSnapshots] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
      })
      .from(inventoryAuditAssignees)
      .innerJoin(users, eq(inventoryAuditAssignees.userId, users.id))
      .where(eq(inventoryAuditAssignees.inventoryAuditId, auditId))
      .orderBy(asc(users.name), asc(users.email)),
    db
      .select({ id: categories.id, name: categories.name })
      .from(inventoryAuditCategories)
      .innerJoin(
        categories,
        and(
          eq(inventoryAuditCategories.categoryId, categories.id),
          eq(categories.storeId, storeId),
        ),
      )
      .where(eq(inventoryAuditCategories.inventoryAuditId, auditId))
      .orderBy(asc(categories.name)),
    db
      .select({
        id: products.id,
        productName: products.name,
        productImage: products.images,
        stockKind: products.stockKind,
        trackUnits: products.trackUnits,
      })
      .from(inventoryAuditProducts)
      .innerJoin(
        products,
        and(eq(inventoryAuditProducts.productId, products.id), eq(products.storeId, storeId)),
      )
      .where(eq(inventoryAuditProducts.inventoryAuditId, auditId))
      .orderBy(asc(products.name)),
    db
      .select({
        id: inventoryAuditProductSnapshots.id,
        productId: inventoryAuditProductSnapshots.productId,
        productName: inventoryAuditProductSnapshots.productName,
        productImage: inventoryAuditProductSnapshots.productImage,
        stockKind: inventoryAuditProductSnapshots.stockKind,
        trackUnits: inventoryAuditProductSnapshots.trackUnits,
      })
      .from(inventoryAuditProductSnapshots)
      .where(eq(inventoryAuditProductSnapshots.inventoryAuditId, auditId))
      .orderBy(asc(inventoryAuditProductSnapshots.productName)),
  ]);

  const scopeProducts: InventoryAuditScopeProduct[] =
    audit.status === "pending"
      ? selectedProducts.map((product) => ({ id: product.id, name: product.productName }))
      : productSnapshots.map((product) => ({ id: product.productId, name: product.productName }));
  const scopeContext = await getInventoryAuditScopeContext(
    storeId,
    scopeProducts.map((product) => product.id),
  );
  const scopeGroups = buildInventoryAuditScopeGroups(
    scopeProducts,
    scopeContext.categories,
    scopeContext.assignments,
  );

  if (audit.status === "pending") {
    return {
      ...audit,
      assignees,
      categories: selectedCategories,
      scopeGroups,
      products: selectedProducts.map((product) => ({
        id: product.id,
        productId: product.id,
        productName: product.productName,
        productImage: product.productImage?.[0] ?? null,
        stockKind: product.stockKind,
        trackUnits: product.trackUnits,
        records: [],
      })),
    };
  }

  if (productSnapshots.length === 0) {
    return { ...audit, assignees, categories: selectedCategories, scopeGroups, products: [] };
  }

  const records = await db
    .select({
      id: inventoryAuditRecords.id,
      productSnapshotId: inventoryAuditRecords.productSnapshotId,
      recordNumber: inventoryAuditRecords.recordNumber,
      referenceNumber: inventoryAuditRecords.referenceNumber,
      serialNumber: inventoryAuditRecords.serialNumber,
      condition: inventoryAuditRecords.condition,
      notes: inventoryAuditRecords.notes,
      photoUrls: inventoryAuditRecords.photoUrls,
      checkedAt: inventoryAuditRecords.checkedAt,
    })
    .from(inventoryAuditRecords)
    .where(
      inArray(
        inventoryAuditRecords.productSnapshotId,
        productSnapshots.map((product) => product.id),
      ),
    )
    .orderBy(asc(inventoryAuditRecords.recordNumber));

  const recordsByProduct = new Map<string, typeof records>();
  for (const record of records) {
    const current = recordsByProduct.get(record.productSnapshotId) ?? [];
    current.push(record);
    recordsByProduct.set(record.productSnapshotId, current);
  }

  return {
    ...audit,
    assignees,
    categories: selectedCategories,
    scopeGroups,
    products: productSnapshots.map((product) => ({
      ...product,
      records: (recordsByProduct.get(product.id) ?? []).map((record) => ({
        ...record,
        photoUrls: record.photoUrls ?? [],
      })),
    })),
  };
}

export async function searchInventoryAuditProducts(storeId: string, query: string) {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const candidates = await db
    .select({
      id: products.id,
      name: products.name,
      quantity: products.quantity,
      stockKind: products.stockKind,
      trackUnits: products.trackUnits,
    })
    .from(products)
    .where(
      and(
        eq(products.storeId, storeId),
        ...tokens.map((token) => like(products.name, `%${escapeLikePattern(token)}%`)),
      ),
    )
    .orderBy(asc(products.name))
    .limit(30);

  return addInventoryAuditRecordAvailability(candidates);
}

export async function getInventoryAuditAllProducts(storeId: string) {
  const candidates = await db
    .select({
      id: products.id,
      name: products.name,
      quantity: products.quantity,
      stockKind: products.stockKind,
      trackUnits: products.trackUnits,
    })
    .from(products)
    .where(eq(products.storeId, storeId))
    .orderBy(asc(products.name))
    .limit(5001);

  return addInventoryAuditRecordAvailability(candidates);
}

export async function getInventoryAuditCategoryProducts(storeId: string, categoryId: string) {
  const categoryRows = await db
    .select({ id: categories.id, parentId: categories.parentId, name: categories.name })
    .from(categories)
    .where(eq(categories.storeId, storeId));
  const categoryIds = getCategoryIdsWithDescendants([categoryId], categoryRows);

  if (categoryIds.length === 0) {
    throw new ORPCError("NOT_FOUND", { message: "errors.notFound" });
  }

  const productsInCategory = await db
    .select({
      id: products.id,
      name: products.name,
      quantity: products.quantity,
      stockKind: products.stockKind,
      trackUnits: products.trackUnits,
    })
    .from(products)
    .leftJoin(productCategories, eq(productCategories.productId, products.id))
    .where(
      and(
        eq(products.storeId, storeId),
        or(
          inArray(productCategories.categoryId, categoryIds),
          inArray(products.categoryId, categoryIds),
        ),
      ),
    )
    .orderBy(asc(products.name));

  return addInventoryAuditRecordAvailability([
    ...new Map(productsInCategory.map((product) => [product.id, product])).values(),
  ]);
}

interface CreateInventoryAuditParams {
  storeId: string;
  userId: string;
  title?: string;
  scheduledDate: string;
  assigneeIds: string[];
  productIds: string[];
  categoryIds: string[];
}

export async function createInventoryAudit({
  storeId,
  userId,
  title,
  scheduledDate,
  assigneeIds,
  productIds,
  categoryIds,
}: CreateInventoryAuditParams) {
  return db.transaction(async (tx) => {
    const [validAssignees, validProducts, validCategories] = await Promise.all([
      tx
        .select({ id: storeMembers.userId })
        .from(storeMembers)
        .where(and(eq(storeMembers.storeId, storeId), inArray(storeMembers.userId, assigneeIds))),
      productIds.length > 0
        ? tx
            .select({ id: products.id })
            .from(products)
            .where(and(eq(products.storeId, storeId), inArray(products.id, productIds)))
        : Promise.resolve([]),
      categoryIds.length > 0
        ? tx
            .select({ id: categories.id })
            .from(categories)
            .where(and(eq(categories.storeId, storeId), inArray(categories.id, categoryIds)))
        : Promise.resolve([]),
    ]);

    if (
      validAssignees.length !== assigneeIds.length ||
      validProducts.length !== productIds.length ||
      validCategories.length !== categoryIds.length
    ) {
      throw new ORPCError("BAD_REQUEST", { message: "errors.invalidData" });
    }

    const [created] = await tx
      .insert(inventoryAudits)
      .values({
        storeId,
        title: title?.trim() || null,
        scheduledDate,
        createdBy: userId,
      })
      .$returningId();

    await tx.insert(inventoryAuditAssignees).values(
      assigneeIds.map((assigneeId) => ({
        inventoryAuditId: created.id,
        userId: assigneeId,
      })),
    );

    const productBatchSize = 500;
    for (let index = 0; index < productIds.length; index += productBatchSize) {
      await tx.insert(inventoryAuditProducts).values(
        productIds.slice(index, index + productBatchSize).map((productId) => ({
          inventoryAuditId: created.id,
          productId,
        })),
      );
    }

    if (categoryIds.length > 0) {
      await tx.insert(inventoryAuditCategories).values(
        categoryIds.map((categoryId) => ({
          inventoryAuditId: created.id,
          categoryId,
        })),
      );
    }

    return { id: created.id };
  });
}

export async function startInventoryAudit({
  storeId,
  auditId,
}: {
  storeId: string;
  auditId: string;
}) {
  return db.transaction(async (tx) => {
    const [audit] = await tx
      .select({
        id: inventoryAudits.id,
        status: inventoryAudits.status,
      })
      .from(inventoryAudits)
      .where(and(eq(inventoryAudits.id, auditId), eq(inventoryAudits.storeId, storeId)))
      .limit(1)
      .for("update");

    if (!audit) {
      throw new ORPCError("NOT_FOUND", { message: "errors.notFound" });
    }

    if (audit.status === "in_progress") {
      return { status: audit.status };
    }

    if (audit.status !== "pending") {
      throw new ORPCError("BAD_REQUEST", { message: "errors.invalidData" });
    }

    const [directRows, categoryRows] = await Promise.all([
      tx
        .select({ productId: inventoryAuditProducts.productId })
        .from(inventoryAuditProducts)
        .where(eq(inventoryAuditProducts.inventoryAuditId, auditId)),
      tx
        .select({ categoryId: categories.id })
        .from(inventoryAuditCategories)
        .innerJoin(
          categories,
          and(
            eq(inventoryAuditCategories.categoryId, categories.id),
            eq(categories.storeId, storeId),
          ),
        )
        .where(eq(inventoryAuditCategories.inventoryAuditId, auditId)),
    ]);

    const directProductIds = directRows.map((row) => row.productId);
    const categoryIds = categoryRows.map((row) => row.categoryId);
    const [directProducts, categoryProductRows] = await Promise.all([
      directProductIds.length > 0
        ? tx
            .select({
              id: products.id,
              name: products.name,
              images: products.images,
              quantity: products.quantity,
              stockKind: products.stockKind,
              trackUnits: products.trackUnits,
            })
            .from(products)
            .where(and(eq(products.storeId, storeId), inArray(products.id, directProductIds)))
        : Promise.resolve([]),
      categoryIds.length > 0
        ? tx
            .select({ id: products.id })
            .from(products)
            .leftJoin(productCategories, eq(productCategories.productId, products.id))
            .where(
              and(
                eq(products.storeId, storeId),
                or(
                  inArray(productCategories.categoryId, categoryIds),
                  inArray(products.categoryId, categoryIds),
                ),
              ),
            )
        : Promise.resolve([]),
    ]);
    const categoryProductIds = [...new Set(categoryProductRows.map((product) => product.id))];
    const categoryProducts =
      categoryProductIds.length > 0
        ? await tx
            .select({
              id: products.id,
              name: products.name,
              images: products.images,
              quantity: products.quantity,
              stockKind: products.stockKind,
              trackUnits: products.trackUnits,
            })
            .from(products)
            .where(and(eq(products.storeId, storeId), inArray(products.id, categoryProductIds)))
        : [];
    const selectedProducts = mergeInventoryAuditProducts(directProducts, categoryProducts);
    const trackedProductIds = selectedProducts
      .filter((product) => product.stockKind === "returnable" && product.trackUnits)
      .map((product) => product.id);
    const trackedUnits =
      trackedProductIds.length > 0
        ? await tx
            .select({
              id: productUnits.id,
              productId: productUnits.productId,
              identifier: productUnits.identifier,
              serialNumber: productUnits.serialNumber,
            })
            .from(productUnits)
            .where(
              and(
                inArray(productUnits.productId, trackedProductIds),
                eq(productUnits.lifecycleStatus, "active"),
              ),
            )
            .orderBy(asc(productUnits.productId), asc(productUnits.identifier))
        : [];
    const unitsByProduct = new Map<string, typeof trackedUnits>();
    for (const unit of trackedUnits) {
      const current = unitsByProduct.get(unit.productId) ?? [];
      current.push(unit);
      unitsByProduct.set(unit.productId, current);
    }

    const snapshots = selectedProducts.map((product) => ({
      id: nanoid(),
      inventoryAuditId: auditId,
      productId: product.id,
      productName: product.name,
      productImage: product.images?.[0] ?? null,
      stockKind: product.stockKind,
      trackUnits: product.trackUnits,
    }));
    const snapshotIdByProduct = new Map(
      snapshots.map((snapshot) => [snapshot.productId, snapshot.id]),
    );
    const recordRows = selectedProducts.flatMap((product) => {
      const productSnapshotId = snapshotIdByProduct.get(product.id);
      if (!productSnapshotId) {
        throw new Error("Missing inventory audit product snapshot");
      }

      return buildInventoryAuditRecordSeeds({
        id: product.id,
        quantity: product.quantity,
        stockKind: product.stockKind,
        trackUnits: product.trackUnits,
        units: unitsByProduct.get(product.id) ?? [],
      }).map((record) => ({
        id: nanoid(),
        productSnapshotId,
        photoUrls: [],
        ...record,
      }));
    });

    if (snapshots.length > 0) {
      await tx.insert(inventoryAuditProductSnapshots).values(snapshots);
    }

    const recordBatchSize = 500;
    for (let index = 0; index < recordRows.length; index += recordBatchSize) {
      await tx
        .insert(inventoryAuditRecords)
        .values(recordRows.slice(index, index + recordBatchSize));
    }

    await tx
      .update(inventoryAudits)
      .set({ status: "in_progress", startedAt: new Date(), updatedAt: new Date() })
      .where(eq(inventoryAudits.id, auditId));

    return { status: "in_progress" as const };
  });
}

export async function updateInventoryAuditRecord({
  storeId,
  auditId,
  recordId,
  condition,
  notes,
  photoUrls,
  checked,
}: {
  storeId: string;
  auditId: string;
  recordId: string;
  condition?: "good" | "worn" | "damaged" | "missing" | null;
  notes?: string | null;
  photoUrls?: string[] | null;
  checked?: boolean;
}) {
  if (photoUrls?.some((photoUrl) => !isOwnedImageUrl(photoUrl, `${storeId}/inventory-audits`))) {
    throw new ORPCError("BAD_REQUEST", { message: "errors.invalidData" });
  }

  return db.transaction(async (tx) => {
    const [audit] = await tx
      .select({ id: inventoryAudits.id, status: inventoryAudits.status })
      .from(inventoryAudits)
      .where(and(eq(inventoryAudits.id, auditId), eq(inventoryAudits.storeId, storeId)))
      .limit(1)
      .for("update");

    if (!audit) {
      throw new ORPCError("NOT_FOUND", { message: "errors.notFound" });
    }
    if (audit.status !== "in_progress") {
      throw new ORPCError("BAD_REQUEST", { message: "errors.invalidData" });
    }

    const [record] = await tx
      .select({
        id: inventoryAuditRecords.id,
        condition: inventoryAuditRecords.condition,
        notes: inventoryAuditRecords.notes,
        photoUrls: inventoryAuditRecords.photoUrls,
        checkedAt: inventoryAuditRecords.checkedAt,
      })
      .from(inventoryAuditRecords)
      .innerJoin(
        inventoryAuditProductSnapshots,
        eq(inventoryAuditRecords.productSnapshotId, inventoryAuditProductSnapshots.id),
      )
      .where(
        and(
          eq(inventoryAuditRecords.id, recordId),
          eq(inventoryAuditProductSnapshots.inventoryAuditId, auditId),
        ),
      )
      .limit(1)
      .for("update");

    if (!record) {
      throw new ORPCError("NOT_FOUND", { message: "errors.notFound" });
    }

    const hasContentChanges =
      condition !== undefined || notes !== undefined || photoUrls !== undefined;
    if (!canUpdateInventoryAuditRecord(record.checkedAt, hasContentChanges, checked)) {
      throw new ORPCError("BAD_REQUEST", { message: "errors.invalidData" });
    }

    const nextCondition = condition === undefined ? record.condition : condition;
    const nextChecked = checked ?? record.checkedAt !== null;
    if (nextChecked && !nextCondition) {
      throw new ORPCError("BAD_REQUEST", { message: "errors.invalidData" });
    }

    const nextNotes = notes === undefined ? record.notes : notes?.trim() || null;
    const nextPhotoUrls = photoUrls === undefined ? (record.photoUrls ?? []) : (photoUrls ?? []);
    const now = new Date();
    await tx
      .update(inventoryAuditRecords)
      .set({
        condition: nextCondition,
        notes: nextNotes,
        photoUrls: nextPhotoUrls,
        checkedAt: nextChecked ? (record.checkedAt ?? now) : null,
        updatedAt: now,
      })
      .where(eq(inventoryAuditRecords.id, recordId));

    return { id: recordId };
  });
}

export async function completeInventoryAudit({
  storeId,
  auditId,
}: {
  storeId: string;
  auditId: string;
}) {
  return db.transaction(async (tx) => {
    const [audit] = await tx
      .select({ id: inventoryAudits.id, status: inventoryAudits.status })
      .from(inventoryAudits)
      .where(and(eq(inventoryAudits.id, auditId), eq(inventoryAudits.storeId, storeId)))
      .limit(1)
      .for("update");

    if (!audit) {
      throw new ORPCError("NOT_FOUND", { message: "errors.notFound" });
    }
    if (audit.status === "completed") {
      return { status: audit.status };
    }
    if (audit.status !== "in_progress") {
      throw new ORPCError("BAD_REQUEST", { message: "errors.invalidData" });
    }

    await tx
      .update(inventoryAudits)
      .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
      .where(eq(inventoryAudits.id, auditId));

    return { status: "completed" as const };
  });
}
