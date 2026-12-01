import assert from "node:assert/strict";
import test from "node:test";

import { buildInventoryAuditScopeGroups } from "./util.inventory-audit-scope";

const categories = [
  { id: "building", parentId: null, name: "Building" },
  { id: "room", parentId: "building", name: "Room" },
  { id: "office", parentId: "building", name: "Office" },
  { id: "vehicles", parentId: null, name: "Vehicles" },
];

test("groups a product under the deepest assigned category, not its ancestor", () => {
  const groups = buildInventoryAuditScopeGroups([{ id: "desk", name: "Desk" }], categories, [
    { productId: "desk", categoryId: "building" },
    { productId: "desk", categoryId: "room" },
  ]);

  assert.deepEqual(groups, [
    {
      id: "room",
      name: "Building > Room",
      products: [{ id: "desk", name: "Desk" }],
    },
  ]);
});

test("shows a product in multiple independent deepest categories without duplicates in a group", () => {
  const groups = buildInventoryAuditScopeGroups([{ id: "desk", name: "Desk" }], categories, [
    { productId: "desk", categoryId: "room" },
    { productId: "desk", categoryId: "office" },
    { productId: "desk", categoryId: "room" },
  ]);

  assert.deepEqual(
    groups.map((group) => [group.id, group.name, group.products]),
    [
      ["office", "Building > Office", [{ id: "desk", name: "Desk" }]],
      ["room", "Building > Room", [{ id: "desk", name: "Desk" }]],
    ],
  );
});

test("places products without valid category assignments in the uncategorized group", () => {
  const groups = buildInventoryAuditScopeGroups(
    [
      { id: "desk", name: "Desk" },
      { id: "lamp", name: "Lamp" },
    ],
    categories,
    [{ productId: "lamp", categoryId: "missing-category" }],
  );

  assert.deepEqual(groups, [
    {
      id: null,
      name: null,
      products: [
        { id: "desk", name: "Desk" },
        { id: "lamp", name: "Lamp" },
      ],
    },
  ]);
});
