import type { ProductTaxSettings, TaxSettings } from "@louez/types";
import { getEffectiveTaxRate, taxSettingsToConfig } from "@louez/utils";

import { useStoreTaxSettings } from "@/contexts/store-context";

/**
 * Effective VAT rate for a product, honoring the store's enabled flag and the
 * product's own override. `null` when taxes are disabled, so `Price` renders a
 * single amount; a missing product override inherits the store default rate.
 */
export const getProductTaxRate = (
  storeTaxSettings: TaxSettings | undefined,
  productTaxSettings?: ProductTaxSettings | null,
): number | null =>
  getEffectiveTaxRate(taxSettingsToConfig(storeTaxSettings), productTaxSettings);

/** Client-side variant of `getProductTaxRate` reading the store tax settings from context. */
export const useProductTaxRate = (
  productTaxSettings?: ProductTaxSettings | null,
): number | null => {
  const storeTaxSettings = useStoreTaxSettings();
  return getProductTaxRate(storeTaxSettings, productTaxSettings);
};
