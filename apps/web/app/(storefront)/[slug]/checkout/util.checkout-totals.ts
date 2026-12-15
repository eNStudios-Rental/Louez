import type { TaxSettings } from "@louez/types";
import { calculateTaxBreakdown, taxSettingsToConfig } from "@louez/utils";

import type { ReservationMode } from "./checkout.types";

/** Stripe refuses charges under this amount; mirrors the server rule. */
const MINIMUM_CHARGE_AMOUNT = 0.5;

export interface CheckoutTotalsInput {
  /** Rental lines after tier discounts, before promo. */
  subtotal: number;
  /** Promo discount already capped to the subtotal by the server. */
  discountAmount: number;
  deliveryFee: number;
  /** Estimated Tulip premium when the opt-in applies, else 0. */
  insuranceAmount: number;
  /** Online deposit percentage (1-100); 100 = full payment. */
  depositPercentage: number;
  reservationMode: ReservationMode;
  taxSettings?: TaxSettings;
  /**
   * Per-line rental amounts and effective VAT rates. When present, the tax
   * breakdown follows the server's per-line rule; when absent, the whole
   * subtotal uses the store rate.
   */
  lines?: Array<{ amount: number; taxRate: number | null }>;
}

export interface CheckoutTotals {
  subtotalWithInsurance: number;
  /** What the reservation costs, VAT included: the amount actually charged. */
  total: number;
  taxEnabled: boolean;
  /** Total excluding VAT (delivery taxed at the store rate, insurance exempt). */
  subtotalExclTax: number;
  /** VAT amount included in `total`; 0 when taxes are disabled. */
  taxAmount: number;
  isPartialPayment: boolean;
  /** Charged at checkout in payment mode (full total or the deposit). */
  amountDueNow: number;
  /** Left to pay at pickup when a deposit is charged online. */
  remainingAmount: number;
}

export type CheckoutSubtotalDisplay =
  | { kind: "amount"; amount: number }
  | { kind: "negotiable" }
  | { kind: "amountAndNegotiable"; amount: number };

export const getCheckoutSubtotalDisplay = ({
  subtotal,
  originalSubtotal,
  totalSavings,
  hasNegotiableItems,
}: {
  subtotal: number;
  originalSubtotal: number;
  totalSavings: number;
  hasNegotiableItems: boolean;
}): CheckoutSubtotalDisplay => {
  const amount = totalSavings > 0 ? originalSubtotal : subtotal;

  if (!hasNegotiableItems) {
    return { kind: "amount", amount };
  }

  return amount > 0 ? { kind: "amountAndNegotiable", amount } : { kind: "negotiable" };
};

export type CheckoutSubmitLabel =
  | { kind: "request" }
  | { kind: "pay"; amount: number }
  | { kind: "payDeposit"; amount: number };

const roundToCents = (amount: number): number => Math.round(amount * 100) / 100;

/**
 * Single source for the summary, the deposit line and the submit label.
 * The partial deposit follows the server (`getCheckoutChargeAmount`): a
 * percentage of the full total, delivery and insurance included, floored to
 * the Stripe minimum and capped to the total.
 */
export const calculateCheckoutTotals = ({
  subtotal,
  discountAmount,
  deliveryFee,
  insuranceAmount,
  depositPercentage,
  reservationMode,
  taxSettings,
  lines,
}: CheckoutTotalsInput): CheckoutTotals => {
  const subtotalWithInsurance = roundToCents(subtotal + insuranceAmount);
  const taxConfig = taxSettingsToConfig(taxSettings);
  const taxableLines =
    lines !== undefined
      ? lines.map((line, index) => ({
          id: `item:${index}`,
          amount: line.amount,
          taxRate: line.taxRate,
        }))
      : [
          {
            id: "items",
            amount: subtotal,
            taxRate: taxConfig?.enabled ? taxConfig.rate : null,
          },
        ];
  const taxCalculation = calculateTaxBreakdown({
    lines: [
      ...taxableLines,
      ...(insuranceAmount > 0
        ? [{ id: "insurance", amount: insuranceAmount, taxRate: null }]
        : []),
    ],
    deliveryFee,
    discountAmount: Math.min(Math.max(0, discountAmount), Math.max(0, subtotal)),
    taxConfig,
  });
  const total = roundToCents(taxCalculation.totalInclTax);
  const taxEnabled = taxConfig?.enabled ?? false;
  const subtotalExclTax = roundToCents(taxCalculation.subtotalExclTax);
  const taxAmount = taxEnabled ? roundToCents(taxCalculation.taxAmount) : 0;
  const isPartialPayment = reservationMode === "payment" && depositPercentage < 100;

  if (!isPartialPayment) {
    return {
      subtotalWithInsurance,
      total,
      taxEnabled,
      subtotalExclTax,
      taxAmount,
      isPartialPayment: false,
      amountDueNow: reservationMode === "payment" ? total : 0,
      remainingAmount: reservationMode === "payment" ? 0 : total,
    };
  }

  const rawDeposit = roundToCents(total * depositPercentage) / 100;
  const amountDueNow = roundToCents(Math.min(Math.max(rawDeposit, MINIMUM_CHARGE_AMOUNT), total));

  return {
    subtotalWithInsurance,
    total,
    taxEnabled,
    subtotalExclTax,
    taxAmount,
    isPartialPayment: true,
    amountDueNow,
    remainingAmount: roundToCents(total - amountDueNow),
  };
};

export const getCheckoutSubmitLabel = (
  totals: CheckoutTotals,
  reservationMode: ReservationMode,
): CheckoutSubmitLabel => {
  if (reservationMode !== "payment") {
    return { kind: "request" };
  }
  return totals.isPartialPayment
    ? { kind: "payDeposit", amount: totals.amountDueNow }
    : { kind: "pay", amount: totals.amountDueNow };
};

export interface CustomerDiscountBreakdown {
  discountPercent: number;
  discountAmount: number;
  totalDiscountAmount: number;
  normalTotal: number;
  discountedTotal: number;
}

export const calculateCustomerDiscountBreakdown = ({
  subtotal,
  promoDiscountAmount = 0,
  customerDiscountPercent = 0,
  deliveryFee = 0,
  insuranceAmount = 0,
}: {
  subtotal: number;
  promoDiscountAmount?: number;
  customerDiscountPercent?: number;
  deliveryFee?: number;
  insuranceAmount?: number;
}): CustomerDiscountBreakdown => {
  const safePercent = Math.min(100, Math.max(0, Math.round(customerDiscountPercent || 0)));
  const remainingSubtotal = Math.max(0, roundToCents(subtotal - promoDiscountAmount));
  const discountAmount =
    safePercent > 0 ? roundToCents(remainingSubtotal * (safePercent / 100)) : 0;
  const totalDiscountAmount = Math.min(subtotal, roundToCents(promoDiscountAmount + discountAmount));
  const normalTotal = roundToCents(remainingSubtotal + deliveryFee + insuranceAmount);
  const discountedTotal = roundToCents(
    Math.max(0, subtotal - totalDiscountAmount) + deliveryFee + insuranceAmount,
  );

  return {
    discountPercent: safePercent,
    discountAmount,
    totalDiscountAmount,
    normalTotal,
    discountedTotal,
  };
};
