import type { ProductTaxSettings, TaxSettings } from "@louez/types";

import {
  calculateTaxFromExclusive,
  extractExclusiveFromInclusive,
  getEffectiveTaxRate,
  taxSettingsToConfig,
} from "./tax";

/** Whether a stored/entered price already contains VAT, or excludes it. */
export type PriceTaxDisplayMode = TaxSettings["displayMode"];

/** Which of the two derived amounts is the number that was stored/typed. */
export type PriceTaxMode = "net" | "gross";

export interface PriceDisplayResolution {
  /** Amount excluding tax (netto / HT). */
  net: number;
  /** Amount including tax (brutto / TTC). */
  gross: number;
  /** VAT portion, rounded to cents. */
  tax: number;
  /** Applied rate, or `null` when tax is disabled/not applicable. */
  rate: number | null;
  /** Unit of the input amount, derived from `displayMode`. */
  storedMode: PriceTaxMode;
}

const roundMoney = (amount: number): number => Math.round(amount * 100) / 100;

/**
 * Resolve both sides of the net↔gross pair from one stored amount.
 *
 * The store's `displayMode` decides what the stored amount means: `inclusive`
 * (default) = the amount is brutto, `exclusive` = the amount is netto. This is
 * the single boundary where a catalog price is converted, so every surface
 * shows the same pair and never bakes in a rate of its own.
 */
export function resolvePriceDisplay({
  amount,
  displayMode = "inclusive",
  taxRate,
}: {
  amount: number;
  displayMode?: PriceTaxDisplayMode;
  /** Effective VAT rate in percent. `null`/`undefined` = no tax applies. */
  taxRate: number | null | undefined;
}): PriceDisplayResolution {
  const safeAmount = Number.isFinite(amount) ? roundMoney(amount) : 0;
  const rate = taxRate != null && Number.isFinite(taxRate) && taxRate >= 0 ? taxRate : null;
  const storedMode: PriceTaxMode = displayMode === "exclusive" ? "net" : "gross";

  if (rate === null) {
    return { net: safeAmount, gross: safeAmount, tax: 0, rate: null, storedMode };
  }

  if (storedMode === "gross") {
    const net = extractExclusiveFromInclusive(safeAmount, rate);
    return {
      net,
      gross: safeAmount,
      tax: roundMoney(safeAmount - net),
      rate,
      storedMode,
    };
  }

  const tax = calculateTaxFromExclusive(safeAmount, rate);
  return {
    net: safeAmount,
    gross: roundMoney(safeAmount + tax),
    tax,
    rate,
    storedMode,
  };
}

/**
 * Resolve the pair for a product, honoring the store's tax settings and the
 * product's own rate override.
 */
export function resolveProductPriceDisplay({
  amount,
  taxSettings,
  productTaxSettings,
}: {
  amount: number;
  taxSettings: TaxSettings | undefined;
  productTaxSettings?: ProductTaxSettings | null;
}): PriceDisplayResolution {
  const taxConfig = taxSettingsToConfig(taxSettings);
  return resolvePriceDisplay({
    amount,
    displayMode: taxSettings?.displayMode ?? "inclusive",
    taxRate: getEffectiveTaxRate(taxConfig, productTaxSettings),
  });
}
