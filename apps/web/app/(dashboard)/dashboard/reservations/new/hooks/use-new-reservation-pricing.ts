import { useCallback, useMemo } from "react";
import { useStoreTimezone } from "@/contexts/store-context";

import {
  calculateFixedPrice,
  calculateDurationMinutes,
  calculateRateBasedPrice,
  calculateSeasonalAwarePrice,
  findApplicableTier,
  isRateBasedProduct,
  resolveReservationPricingPeriod,
} from "@louez/utils";
import { getDetailedDuration } from "@/lib/utils/duration";

import type { PricingMode, PricingTier, Rate } from "@louez/types";

import type { CustomItem, Product, ProductPricingDetails, SelectedProduct } from "../types";

interface UseNewReservationPricingParams {
  startDate: Date | undefined;
  endDate: Date | undefined;
  productionStartDate?: Date | null;
  productionEndDate?: Date | null;
  selectedProducts: SelectedProduct[];
  customItems: CustomItem[];
  products: Product[];
}

export function useNewReservationPricing({
  startDate,
  endDate,
  productionStartDate,
  productionEndDate,
  selectedProducts,
  customItems,
  products,
}: UseNewReservationPricingParams) {
  const timezone = useStoreTimezone();
  const calculateDurationForMode = useCallback(
    (reservationStartDate: Date, reservationEndDate: Date, mode: PricingMode): number => {
      const diffMs = reservationEndDate.getTime() - reservationStartDate.getTime();
      if (mode === "hour") {
        return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
      }
      if (mode === "week") {
        return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24 * 7)));
      }
      return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    },
    [],
  );

  const pricingPeriod = useMemo(
    () =>
      resolveReservationPricingPeriod({
        startDate,
        endDate,
        productionStartDate,
        productionEndDate,
      }),
    [endDate, productionEndDate, productionStartDate, startDate],
  );
  const pricingStartDate = pricingPeriod.startDate;
  const pricingEndDate = pricingPeriod.endDate;
  const usesProductionPeriod = pricingPeriod.usesProductionPeriod;

  const duration = useMemo(() => {
    if (!pricingStartDate || !pricingEndDate) {
      return 0;
    }

    return calculateDurationForMode(pricingStartDate, pricingEndDate, "day");
  }, [calculateDurationForMode, pricingEndDate, pricingStartDate]);

  const detailedDuration = useMemo(() => {
    if (!pricingStartDate || !pricingEndDate) {
      return null;
    }

    return getDetailedDuration(pricingStartDate, pricingEndDate);
  }, [pricingEndDate, pricingStartDate]);

  const hasItems = selectedProducts.length > 0 || customItems.length > 0;

  const getProductPricingDetails = useCallback(
    (product: Product, selectedItem?: SelectedProduct): ProductPricingDetails => {
      const productPricingMode = product.pricingMode ?? "day";
      const basePrice = parseFloat(product.price);
      const hasPriceOverride = Boolean(selectedItem?.priceOverride);
      const quantity = selectedItem?.quantity ?? 1;
      const rateBased = isRateBasedProduct({ basePeriodMinutes: product.basePeriodMinutes });

      const productDuration =
        product.pricingKind === "fixed"
          ? 1
          : pricingStartDate && pricingEndDate
            ? calculateDurationForMode(pricingStartDate, pricingEndDate, productPricingMode)
            : 0;

      if (product.priceNegotiable && !hasPriceOverride) {
        return {
          productPricingMode,
          productDuration,
          basePrice,
          calculatedPrice: basePrice,
          effectivePrice: 0,
          hasPriceOverride: false,
          hasDiscount: false,
          applicableTierDiscountPercent: null,
          hasTieredPricing: false,
          isRateBased: rateBased,
          lineSubtotal: 0,
          lineOriginalSubtotal: 0,
          lineSavings: 0,
          reductionPercent: null,
          ratePlan: null,
          basePeriodMinutes: product.basePeriodMinutes ?? null,
        };
      }

      if (product.pricingKind === "fixed") {
        const fixedResult = calculateFixedPrice(
          {
            basePrice,
            deposit: parseFloat(product.deposit || "0"),
            pricingMode: productPricingMode,
          },
          quantity,
        );
        const overrideUnitPrice = selectedItem?.priceOverride?.unitPrice;
        const effectivePrice =
          hasPriceOverride && overrideUnitPrice != null ? overrideUnitPrice : basePrice;
        const lineSubtotal = effectivePrice * quantity;

        return {
          productPricingMode,
          productDuration: 1,
          basePrice,
          calculatedPrice: basePrice,
          effectivePrice,
          hasPriceOverride,
          hasDiscount: false,
          applicableTierDiscountPercent: null,
          hasTieredPricing: false,
          isRateBased: false,
          lineSubtotal,
          lineOriginalSubtotal: fixedResult.originalSubtotal,
          lineSavings: fixedResult.originalSubtotal - lineSubtotal,
          reductionPercent: 0,
          ratePlan: null,
          basePeriodMinutes: null,
        };
      }

      const rates: Rate[] = (product.pricingTiers || [])
        .filter(
          (tier): tier is typeof tier & { period: number; price: string } =>
            typeof tier.period === "number" && tier.period > 0 && typeof tier.price === "string",
        )
        .map((tier, index) => ({
          id: tier.id,
          price: parseFloat(tier.price),
          period: tier.period,
          displayOrder: tier.displayOrder ?? index,
        }));

      const productTiers: PricingTier[] = product.pricingTiers.map((tier) => ({
        id: tier.id,
        minDuration: tier.minDuration ?? 1,
        discountPercent: parseFloat(tier.discountPercent ?? "0"),
        displayOrder: tier.displayOrder || 0,
      }));

      const hasSeasonalPricings = (product.seasonalPricings?.length ?? 0) > 0;

      // Seasonal-aware pricing path
      if (hasSeasonalPricings && pricingStartDate && pricingEndDate) {
        const seasonalResult = calculateSeasonalAwarePrice(
          {
            timezone,
            basePrice,
            basePeriodMinutes: product.basePeriodMinutes ?? null,
            deposit: parseFloat(product.deposit || "0"),
            pricingKind: product.pricingKind,
            pricingMode: productPricingMode,
            enforceStrictTiers: product.enforceStrictTiers ?? false,
            tiers: productTiers,
            rates,
          },
          product.seasonalPricings!,
          pricingStartDate,
          pricingEndDate,
          quantity,
        );

        const overrideUnitPrice = selectedItem?.priceOverride?.unitPrice;
        const lineSubtotal =
          hasPriceOverride && overrideUnitPrice != null
            ? overrideUnitPrice * productDuration * quantity
            : seasonalResult.subtotal;

        const dpPerUnitPerPeriod =
          productDuration > 0 ? seasonalResult.subtotal / quantity / productDuration : basePrice;

        return {
          productPricingMode,
          productDuration,
          basePrice,
          calculatedPrice: dpPerUnitPerPeriod,
          effectivePrice:
            hasPriceOverride && overrideUnitPrice != null ? overrideUnitPrice : dpPerUnitPerPeriod,
          hasPriceOverride,
          hasDiscount: seasonalResult.savings > 0,
          applicableTierDiscountPercent: null,
          hasTieredPricing: rates.length > 0 || productTiers.length > 0,
          isRateBased: rateBased,
          lineSubtotal,
          lineOriginalSubtotal: seasonalResult.originalSubtotal,
          lineSavings: seasonalResult.originalSubtotal - lineSubtotal,
          reductionPercent:
            seasonalResult.originalSubtotal > 0
              ? Math.round((seasonalResult.savings / seasonalResult.originalSubtotal) * 100)
              : null,
          ratePlan: null,
          basePeriodMinutes: product.basePeriodMinutes ?? null,
        };
      }

      // Rate-based pricing path (basePeriodMinutes > 0)
      if (rateBased && pricingStartDate && pricingEndDate) {
        const durationMins = calculateDurationMinutes(pricingStartDate, pricingEndDate);

        const rateResult = calculateRateBasedPrice(
          {
            basePrice,
            basePeriodMinutes: product.basePeriodMinutes!,
            deposit: parseFloat(product.deposit || "0"),
            rates,
            enforceStrictTiers: product.enforceStrictTiers ?? false,
          },
          durationMins,
          quantity,
        );

        // For price override: replace the computed subtotal with manual calculation
        const overrideUnitPrice = selectedItem?.priceOverride?.unitPrice;
        const lineSubtotal =
          hasPriceOverride && overrideUnitPrice != null
            ? overrideUnitPrice * productDuration * quantity
            : rateResult.subtotal;

        // calculatedPrice: computed per unit per period (for override dialog reference)
        const dpPerUnitPerPeriod =
          productDuration > 0 ? rateResult.subtotal / quantity / productDuration : basePrice;

        return {
          productPricingMode,
          productDuration,
          basePrice,
          calculatedPrice: dpPerUnitPerPeriod,
          effectivePrice:
            hasPriceOverride && overrideUnitPrice != null ? overrideUnitPrice : dpPerUnitPerPeriod,
          hasPriceOverride,
          hasDiscount: rateResult.savings > 0,
          applicableTierDiscountPercent: null,
          hasTieredPricing: rates.length > 0,
          isRateBased: true,
          lineSubtotal,
          lineOriginalSubtotal: rateResult.originalSubtotal,
          lineSavings: rateResult.originalSubtotal - lineSubtotal,
          reductionPercent: rateResult.reductionPercent,
          ratePlan: rateResult.plan,
          basePeriodMinutes: product.basePeriodMinutes ?? null,
        };
      }

      // Progressive/tiered pricing path
      const applicableTier =
        productDuration > 0 ? findApplicableTier(productTiers, productDuration) : null;
      const applicableTierDiscount = applicableTier?.discountPercent ?? 0;
      const calculatedPrice = applicableTier
        ? basePrice * (1 - applicableTierDiscount / 100)
        : basePrice;

      const effectivePrice = hasPriceOverride
        ? (selectedItem?.priceOverride?.unitPrice ?? calculatedPrice)
        : calculatedPrice;

      const lineSubtotal = effectivePrice * productDuration * quantity;
      const lineOriginalSubtotal = basePrice * productDuration * quantity;

      return {
        productPricingMode,
        productDuration,
        basePrice,
        calculatedPrice,
        effectivePrice,
        hasPriceOverride,
        hasDiscount: Boolean(applicableTier && applicableTierDiscount > 0),
        applicableTierDiscountPercent: applicableTier?.discountPercent ?? null,
        hasTieredPricing: productTiers.length > 0,
        isRateBased: false,
        lineSubtotal,
        lineOriginalSubtotal,
        lineSavings: lineOriginalSubtotal - lineSubtotal,
        reductionPercent: applicableTier?.discountPercent ?? null,
        ratePlan: null,
        basePeriodMinutes: null,
      };
    },
    [calculateDurationForMode, pricingEndDate, pricingStartDate, timezone],
  );

  const getCustomItemTotal = useCallback(
    (item: CustomItem) => {
      if (!pricingStartDate || !pricingEndDate) {
        return 0;
      }

      return (
        item.unitPrice *
        item.quantity *
        calculateDurationForMode(pricingStartDate, pricingEndDate, item.pricingMode)
      );
    },
    [calculateDurationForMode, pricingEndDate, pricingStartDate],
  );

  const { subtotal, originalSubtotal, deposit, totalSavings } = useMemo(() => {
    if (!pricingStartDate || !pricingEndDate || !hasItems || duration === 0) {
      return { subtotal: 0, originalSubtotal: 0, deposit: 0, totalSavings: 0 };
    }

    let subtotalAmount = 0;
    let originalAmount = 0;
    let depositAmount = 0;

    for (const item of selectedProducts) {
      const product = products.find((p) => p.id === item.productId);
      if (!product) continue;

      const productDeposit = parseFloat(product.deposit || "0");
      const pricing = getProductPricingDetails(product, item);

      originalAmount += pricing.lineOriginalSubtotal;
      subtotalAmount += pricing.lineSubtotal;
      depositAmount += productDeposit * item.quantity;
    }

    for (const item of customItems) {
      const itemDuration = calculateDurationForMode(
        pricingStartDate,
        pricingEndDate,
        item.pricingMode,
      );
      const itemTotal = item.unitPrice * itemDuration * item.quantity;
      subtotalAmount += itemTotal;
      originalAmount += itemTotal;
      depositAmount += item.deposit * item.quantity;
    }

    return {
      subtotal: subtotalAmount,
      originalSubtotal: originalAmount,
      deposit: depositAmount,
      totalSavings: originalAmount - subtotalAmount,
    };
  }, [
    calculateDurationForMode,
    customItems,
    duration,
    getProductPricingDetails,
    hasItems,
    pricingEndDate,
    pricingStartDate,
    products,
    selectedProducts,
  ]);

  return {
    calculateDurationForMode,
    duration,
    detailedDuration,
    hasItems,
    subtotal,
    originalSubtotal,
    deposit,
    totalSavings,
    getProductPricingDetails,
    getCustomItemTotal,
    pricingStartDate,
    pricingEndDate,
    usesProductionPeriod,
  };
}
