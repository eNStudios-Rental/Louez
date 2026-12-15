"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";

import { calculateTaxBreakdown, cn, taxSettingsToConfig } from "@louez/utils";

import { Price } from "@/components/storefront/ui/price";
import type { CartItem, CartSummary } from "@/contexts/cart-context";
import { useStoreTaxSettings } from "@/contexts/store-context";
import { useFormatMoney } from "@/hooks/use-format-money";
import { usePricingNow } from "@/hooks/use-pricing-now";
import { getProductTaxRate } from "@/hooks/use-product-tax-rate";
import { calculateCartItemPrice } from "@/lib/utils/cart-pricing";

interface CartTotalsProps {
  summary: CartSummary;
  /** Cart lines, when available, so mixed product VAT rates resolve per line. */
  items?: CartItem[];
  className?: string;
}

/**
 * Subtotal, advertised savings, deposit and the total that counts. The
 * deposit is a hold, so it sits outside the total.
 */
export const CartTotals = ({ summary, items, className }: CartTotalsProps) => {
  const t = useTranslations("storefront.cart");
  const tCommon = useTranslations("common");
  const formatMoney = useFormatMoney();
  const taxSettings = useStoreTaxSettings();
  const now = usePricingNow();
  const { savings, originalSubtotal } = summary.displayableSavings;
  const showSavings = savings > 0;

  // A basket with mixed product VAT rates cannot be resolved from one rate.
  // When the lines are available, break their stored amounts down with the
  // same tax engine the server uses; otherwise fall back to `Price`'s store rate.
  const totalBreakdown = useMemo(() => {
    if (!items || items.length === 0) return null;
    const taxConfig = taxSettingsToConfig(taxSettings);
    if (!taxConfig?.enabled) return null;

    const breakdown = calculateTaxBreakdown({
      lines: items.map((item) => ({
        id: item.lineId,
        amount: calculateCartItemPrice(item, null, null, now).subtotal,
        taxRate: getProductTaxRate(taxSettings, item.taxSettings),
      })),
      taxConfig,
    });
    const isInclusive = taxSettings?.displayMode !== "exclusive";

    return {
      primary: isInclusive ? breakdown.totalInclTax : breakdown.subtotalExclTax,
      secondary: isInclusive ? breakdown.subtotalExclTax : breakdown.totalInclTax,
      primaryLabel: isInclusive ? tCommon("gross") : tCommon("net"),
      secondaryLabel: isInclusive ? tCommon("net") : tCommon("gross"),
    };
  }, [items, now, taxSettings, tCommon]);

  return (
    <dl className={cn("flex flex-col gap-1.5 text-sm", className)} data-slot="cart-totals">
      {showSavings ? (
        <>
          <div className="flex items-baseline justify-between gap-3 text-muted-foreground">
            <dt>{t("subtotal")}</dt>
            <dd className="tabular-nums line-through">{formatMoney(originalSubtotal)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 text-success">
            <dt>{t("discount")}</dt>
            <dd className="tabular-nums">−{formatMoney(savings)}</dd>
          </div>
        </>
      ) : (
        <div className="flex items-baseline justify-between gap-3 text-muted-foreground">
          <dt>{t("subtotal")}</dt>
          <dd className="tabular-nums">{formatMoney(summary.subtotal)}</dd>
        </div>
      )}
      {summary.deposit > 0 ? (
        <div className="flex items-baseline justify-between gap-3 text-muted-foreground">
          <dt>
            {t("deposit")}
            <span className="ml-1 text-xs">· {t("depositHold")}</span>
          </dt>
          <dd className="tabular-nums">{formatMoney(summary.deposit)}</dd>
        </div>
      ) : null}
      <div className="mt-1 flex items-baseline justify-between gap-3 border-t pt-2">
        <dt className="text-base font-medium">{t("total")}</dt>
        <dd>
          {totalBreakdown ? (
            <span className="inline-flex flex-col items-end tabular-nums">
              <span className="inline-flex flex-wrap items-baseline justify-end gap-x-1">
                <data value={totalBreakdown.primary} className="text-lg font-semibold tracking-tight">
                  {formatMoney(totalBreakdown.primary)}
                </data>
                <span className="text-sm font-normal text-muted-foreground">
                  {totalBreakdown.primaryLabel}
                </span>
              </span>
              <span className="mt-0.5 text-[0.75em] font-normal text-muted-foreground opacity-80">
                {formatMoney(totalBreakdown.secondary)} {totalBreakdown.secondaryLabel}
              </span>
            </span>
          ) : (
            <Price amount={summary.total} size="lg" tone="primary" />
          )}
        </dd>
      </div>
      {taxSettings?.enabled ? (
        <p className="text-xs text-muted-foreground">
          {taxSettings.displayMode === "inclusive"
            ? t("pricesIncludeTax")
            : t("pricesExcludeTax")}
        </p>
      ) : null}
    </dl>
  );
};
