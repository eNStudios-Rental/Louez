import assert from "node:assert/strict";
import test from "node:test";

import {
  findInventoryAuditRecordMatches,
  mergeInventoryAuditSelections,
  partitionInventoryAuditProducts,
} from "./utils";

test("merges selected products by ID without duplicating them", () => {
  assert.deepEqual(
    mergeInventoryAuditSelections(
      [
        { id: "one", name: "One" },
        { id: "two", name: "Two" },
      ],
      [
        { id: "two", name: "Updated Two" },
        { id: "three", name: "Three" },
      ],
    ),
    [
      { id: "one", name: "One" },
      { id: "two", name: "Updated Two" },
      { id: "three", name: "Three" },
    ],
  );
});

test("moves only products with at least one fully checked record to the checked section", () => {
  const products = [
    { id: "unchecked", records: [{ checkedAt: null }] },
    { id: "checked", records: [{ checkedAt: new Date() }, { checkedAt: new Date() }] },
    { id: "no-records", records: [] },
    { id: "partial", records: [{ checkedAt: new Date() }, { checkedAt: null }] },
  ];

  const partition = partitionInventoryAuditProducts(products);

  assert.deepEqual(
    partition.unchecked.map((product) => product.id),
    ["unchecked", "no-records", "partial"],
  );
  assert.deepEqual(
    partition.checked.map((product) => product.id),
    ["checked"],
  );
});

test("matches identifiers exactly and returns every ambiguous record", () => {
  const products = [
    {
      id: "product-one",
      records: [
        { id: "record-one", referenceNumber: "REF-1", serialNumber: "SER-1" },
        { id: "record-two", referenceNumber: "REF-2", serialNumber: null },
      ],
    },
    {
      id: "product-two",
      records: [{ id: "record-three", referenceNumber: null, serialNumber: "SER-1" }],
    },
  ];

  assert.deepEqual(findInventoryAuditRecordMatches(products, " REF-1 "), [
    { productId: "product-one", recordId: "record-one" },
  ]);
  assert.deepEqual(findInventoryAuditRecordMatches(products, "SER-1"), [
    { productId: "product-one", recordId: "record-one" },
    { productId: "product-two", recordId: "record-three" },
  ]);
  assert.deepEqual(findInventoryAuditRecordMatches(products, "ref-1"), []);
});
