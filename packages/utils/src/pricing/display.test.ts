import assert from "node:assert/strict";
import { test } from "node:test";

import { resolvePriceDisplay, resolveProductPriceDisplay } from "./display";

test("inclusive mode reads the input as gross and derives net + tax to the cent", () => {
  assert.deepEqual(resolvePriceDisplay({ amount: 123, displayMode: "inclusive", taxRate: 23 }), {
    net: 100,
    gross: 123,
    tax: 23,
    rate: 23,
    storedMode: "gross",
  });

  assert.deepEqual(
    resolvePriceDisplay({ amount: 100, displayMode: "inclusive", taxRate: 20 }),
    {
      net: 83.33,
      gross: 100,
      tax: 16.67,
      rate: 20,
      storedMode: "gross",
    },
  );
});

test("exclusive mode reads the input as net and derives gross + tax", () => {
  assert.deepEqual(resolvePriceDisplay({ amount: 100, displayMode: "exclusive", taxRate: 23 }), {
    net: 100,
    gross: 123,
    tax: 23,
    rate: 23,
    storedMode: "net",
  });

  assert.deepEqual(
    resolvePriceDisplay({ amount: 99.99, displayMode: "exclusive", taxRate: 23 }),
    {
      net: 99.99,
      gross: 122.99,
      tax: 23,
      rate: 23,
      storedMode: "net",
    },
  );
});

test("disabled tax keeps both sides equal and reports no rate", () => {
  const inclusive = resolvePriceDisplay({
    amount: 120,
    displayMode: "inclusive",
    taxRate: null,
  });
  assert.deepEqual(inclusive, {
    net: 120,
    gross: 120,
    tax: 0,
    rate: null,
    storedMode: "gross",
  });

  const exclusive = resolvePriceDisplay({
    amount: 120,
    displayMode: "exclusive",
    taxRate: undefined,
  });
  assert.deepEqual(exclusive, {
    net: 120,
    gross: 120,
    tax: 0,
    rate: null,
    storedMode: "net",
  });
});

test("display mode defaults to inclusive when absent", () => {
  assert.equal(resolvePriceDisplay({ amount: 123, taxRate: 23 }).storedMode, "gross");
});

test("invalid amounts and rates are treated as zero and tax-free", () => {
  assert.deepEqual(resolvePriceDisplay({ amount: Number.NaN, taxRate: 23 }), {
    net: 0,
    gross: 0,
    tax: 0,
    rate: 23,
    storedMode: "gross",
  });
  assert.deepEqual(resolvePriceDisplay({ amount: 50, taxRate: -5 }), {
    net: 50,
    gross: 50,
    tax: 0,
    rate: null,
    storedMode: "gross",
  });
});

test("product resolution honors a custom rate override and tax disabled store", () => {
  const custom = resolveProductPriceDisplay({
    amount: 108,
    taxSettings: { enabled: true, defaultRate: 23, displayMode: "inclusive" },
    productTaxSettings: { inheritFromStore: false, customRate: 8 },
  });
  assert.deepEqual(custom, {
    net: 100,
    gross: 108,
    tax: 8,
    rate: 8,
    storedMode: "gross",
  });

  const disabled = resolveProductPriceDisplay({
    amount: 108,
    taxSettings: { enabled: false, defaultRate: 23, displayMode: "inclusive" },
    productTaxSettings: { inheritFromStore: false, customRate: 8 },
  });
  assert.deepEqual(disabled, {
    net: 108,
    gross: 108,
    tax: 0,
    rate: null,
    storedMode: "gross",
  });
});
