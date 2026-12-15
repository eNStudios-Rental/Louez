import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { TaxSettings } from "@louez/types";

import { resolveNetGrossDisplay } from "./net-gross-price";

const inclusiveTax: TaxSettings = { enabled: true, defaultRate: 23, displayMode: "inclusive" };
const exclusiveTax: TaxSettings = { enabled: true, defaultRate: 23, displayMode: "exclusive" };
const disabledTax: TaxSettings = { enabled: false, defaultRate: 23, displayMode: "inclusive" };

describe("resolveNetGrossDisplay", () => {
  it("reads stored amounts as gross in inclusive mode", () => {
    const resolved = resolveNetGrossDisplay({ amount: 123, taxSettings: inclusiveTax });

    assert.equal(resolved.storedMode, "gross");
    assert.equal(resolved.gross, 123);
    assert.equal(resolved.net, 100);
    assert.equal(resolved.tax, 23);
    assert.equal(resolved.rate, 23);
  });

  it("reads stored amounts as net in exclusive mode", () => {
    const resolved = resolveNetGrossDisplay({ amount: 100, taxSettings: exclusiveTax });

    assert.equal(resolved.storedMode, "net");
    assert.equal(resolved.net, 100);
    assert.equal(resolved.gross, 123);
    assert.equal(resolved.tax, 23);
    assert.equal(resolved.rate, 23);
  });

  it("does not split when taxes are disabled", () => {
    const resolved = resolveNetGrossDisplay({ amount: 120, taxSettings: disabledTax });

    assert.equal(resolved.rate, null);
    assert.equal(resolved.net, 120);
    assert.equal(resolved.gross, 120);
    assert.equal(resolved.tax, 0);
  });

  it("uses a product rate override when provided", () => {
    const resolved = resolveNetGrossDisplay({
      amount: 100,
      taxSettings: exclusiveTax,
      productTaxSettings: { inheritFromStore: false, customRate: 10 },
    });

    assert.equal(resolved.rate, 10);
    assert.equal(resolved.gross, 110);
  });

  it("honors an explicit null rate over the store default", () => {
    const resolved = resolveNetGrossDisplay({
      amount: 100,
      taxSettings: inclusiveTax,
      vatRate: null,
    });

    assert.equal(resolved.rate, null);
    assert.equal(resolved.net, 100);
    assert.equal(resolved.gross, 100);
  });
});
