import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildBulkDiscountPreview,
  calculateBulkDiscountAmount,
  isValidBulkDiscountPercentage,
} from "./bulk-discount";

describe("bulk reservation discounts", () => {
  it("calculates discounted line totals from the currently displayed unit price", () => {
    const preview = buildBulkDiscountPreview(
      [
        {
          lineId: "line-1",
          name: "Camera",
          quantity: 2,
          duration: 3,
          currentUnitPrice: 100,
        },
        {
          lineId: "line-2",
          name: "Lens",
          quantity: 1,
          duration: 2,
          currentUnitPrice: 80,
        },
      ],
      10,
    );

    assert.deepEqual(
      preview.map(({ beforeAmount, discountAmount, finalAmount, finalUnitPrice }) => ({
        beforeAmount,
        discountAmount,
        finalAmount,
        finalUnitPrice,
      })),
      [
        { beforeAmount: 600, discountAmount: 60, finalAmount: 540, finalUnitPrice: 90 },
        { beforeAmount: 160, discountAmount: 16, finalAmount: 144, finalUnitPrice: 72 },
      ],
    );
  });

  it("keeps the original base when another bulk discount is applied later", () => {
    const preview = buildBulkDiscountPreview(
      [
        {
          lineId: "line-1",
          name: "Camera",
          quantity: 1,
          duration: 1,
          currentUnitPrice: 90,
          bulkDiscountBaseUnitPrice: 100,
        },
      ],
      10,
    );

    assert.equal(preview[0]?.finalUnitPrice, 81);
    assert.equal(
      calculateBulkDiscountAmount([
        {
          lineId: "line-1",
          name: "Camera",
          quantity: 1,
          duration: 1,
          currentUnitPrice: preview[0]?.finalUnitPrice ?? 0,
          bulkDiscountBaseUnitPrice: preview[0]?.bulkDiscountBaseUnitPrice,
        },
      ]),
      19,
    );
  });

  it("rejects percentages outside the usable discount range", () => {
    assert.equal(isValidBulkDiscountPercentage(0), false);
    assert.equal(isValidBulkDiscountPercentage(100), true);
    assert.equal(isValidBulkDiscountPercentage(100.01), false);
    assert.equal(isValidBulkDiscountPercentage(null), false);
  });
});
