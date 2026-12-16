// Types
export * from "./types";

// Calculation utilities
export {
  calculateDuration,
  calculateDurationMinutes,
  findApplicableTier,
  calculateEffectivePrice,
  calculateRentalPrice,
  calculateFixedPrice,
  calculateRateBasedPrice,
  calculateUnitPrice,
  generatePricingBreakdown,
  getPricingModeLabel,
  validatePricingTiers,
  sortTiersByDuration,
  getAvailableDurations,
  snapToNearestTier,
  getAvailableDurationMinutes,
  snapToNearestRatePeriod,
  isRateBasedProduct,
  roundCurrency,
  isFixedPriceProduct,
} from "./calculate";

export {
  type DurationUnit,
  priceDurationToMinutes,
  minutesToPriceDuration,
  tierDisplayMaxUnit,
  pricingModeToMinutes,
  perMinuteCost,
  computeReductionPercent,
} from "./conversions";

// Tax utilities
export {
  type TaxConfig,
  type PriceCalculationResultWithTax,
  type TaxableLine,
  type TaxLineCalculation,
  type VatBreakdownEntry,
  type TaxBreakdownCalculation,
  type CalculateTaxBreakdownInput,
  calculateTaxFromExclusive,
  extractExclusiveFromInclusive,
  extractTaxFromInclusive,
  taxSettingsToConfig,
  getEffectiveTaxRate,
  calculateTaxBreakdown,
  applyTaxToCalculation,
  calculateRentalPriceWithTax,
  formatTaxLabel,
} from "./tax";

// Net/gross display resolution
export {
  type PriceTaxDisplayMode,
  type PriceTaxMode,
  type PriceDisplayResolution,
  resolvePriceDisplay,
  resolveProductPriceDisplay,
} from "./display";

// Seasonal pricing
export {
  findSeasonalPricingForDate,
  buildRawSegments,
  calculateSeasonalAwarePrice,
} from "./seasonal";

// Effective reservation pricing period
export {
  type ReservationPricingPeriodInput,
  type ReservationPricingPeriod,
  resolveReservationPricingPeriod,
} from "./period";

// Formatting utilities
export {
  formatDuration,
  formatPricePerUnit,
  formatTierLabel,
  formatDiscount,
  getPriceDisplayInfo,
  generateDurationPreviews,
  formatPricingSummary,
  getUnitLabel,
  formatSavingsBadge,
  formatTierBadge,
} from "./format";
