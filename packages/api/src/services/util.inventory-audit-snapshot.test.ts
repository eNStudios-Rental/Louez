import assert from "node:assert/strict";
import test from "node:test";

import {
  buildInventoryAuditRecordSeeds,
  canUpdateInventoryAuditRecord,
  hasInventoryAuditRecords,
  mergeInventoryAuditProducts,
} from "./util.inventory-audit-snapshot";

test("simple returnable stock creates one numbered record per current unit", () => {
  const records = buildInventoryAuditRecordSeeds({
    id: "product-1",
    quantity: 3,
    stockKind: "returnable",
    trackUnits: false,
    units: [],
  });

  assert.deepEqual(
    records.map((record) => record.recordNumber),
    [1, 2, 3],
  );
});

test("tracked returnable stock snapshots only registered unit identifiers", () => {
  const records = buildInventoryAuditRecordSeeds({
    id: "product-1",
    quantity: 20,
    stockKind: "returnable",
    trackUnits: true,
    units: [
      { id: "unit-1", identifier: "REF-1", serialNumber: "SER-1" },
      { id: "unit-2", identifier: "REF-2", serialNumber: null },
    ],
  });

  assert.deepEqual(records, [
    {
      productUnitId: "unit-1",
      recordNumber: 1,
      referenceNumber: "REF-1",
      serialNumber: "SER-1",
    },
    {
      productUnitId: "unit-2",
      recordNumber: 2,
      referenceNumber: "REF-2",
      serialNumber: null,
    },
  ]);
});

test("consumable and untracked products each create one record", () => {
  for (const stockKind of ["consumable", "untracked"] as const) {
    assert.equal(
      buildInventoryAuditRecordSeeds({
        id: "product-1",
        quantity: 9,
        stockKind,
        trackUnits: false,
        units: [],
      }).length,
      1,
    );
  }
});

test("reports whether a product will create any inventory audit records", () => {
  assert.equal(
    hasInventoryAuditRecords({
      id: "empty-simple",
      quantity: 0,
      stockKind: "returnable",
      trackUnits: false,
      units: [],
    }),
    false,
  );
  assert.equal(
    hasInventoryAuditRecords({
      id: "simple",
      quantity: 2,
      stockKind: "returnable",
      trackUnits: false,
      units: [],
    }),
    true,
  );
  assert.equal(
    hasInventoryAuditRecords({
      id: "empty-tracked",
      quantity: 10,
      stockKind: "returnable",
      trackUnits: true,
      units: [],
    }),
    false,
  );
  assert.equal(
    hasInventoryAuditRecords({
      id: "tracked",
      quantity: 10,
      stockKind: "returnable",
      trackUnits: true,
      units: [{ id: "unit", identifier: "REF-1", serialNumber: null }],
    }),
    true,
  );
  assert.equal(
    hasInventoryAuditRecords({
      id: "zero-quantity-consumable",
      quantity: 0,
      stockKind: "consumable",
      trackUnits: false,
      units: [],
    }),
    true,
  );
});

test("category selection does not duplicate individually selected products", () => {
  const directlySelected = [{ id: "product-1" }, { id: "product-2" }];
  const fromCategories = [{ id: "product-2" }, { id: "product-3" }];

  assert.deepEqual(mergeInventoryAuditProducts(directlySelected, fromCategories), [
    { id: "product-1" },
    { id: "product-2" },
    { id: "product-3" },
  ]);
});

test("checked records can only be changed by explicitly undoing confirmation", () => {
  const checkedAt = new Date();

  assert.equal(canUpdateInventoryAuditRecord(checkedAt, true, false), false);
  assert.equal(canUpdateInventoryAuditRecord(checkedAt, false, true), false);
  assert.equal(canUpdateInventoryAuditRecord(checkedAt, false, false), true);
  assert.equal(canUpdateInventoryAuditRecord(null, true, false), true);
});
