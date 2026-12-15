"use client";

import { useTranslations } from "next-intl";

import { cn, resolvePriceDisplay } from "@louez/utils";

import { useStoreTaxSettings } from "@/contexts/store-context";
import { useFormatMoney } from "@/hooks/use-format-money";

type PriceSize = "sm" | "md" | "lg" | "xl";
type PriceTone = "default" | "primary";

interface PriceProps {
  amount: number;
  /**
   * Price before discount, struck through. The caller applies the store's
   * display cap (`useDiscountVisibility`) before passing it: above the cap
   * only the discounted price shows.
   */
  compareAt?: number | null;
  /** Billing period label ("jour", "3 jours"); rendered as "/ jour". */
  per?: string | null;
  /** Plain suffix without the slash ("Forfait", "TTC"). */
  label?: string | null;
  /** Effective VAT rate for this product; defaults to the store rate. */
  taxRate?: number | null;
  /** Amount outside the VAT base (deposit, insurance, payment, damage estimate). */
  taxExempt?: boolean;
  size?: PriceSize;
  /** `primary` is for the one total that matters on the screen. */
  tone?: PriceTone;
  className?: string;
}

const AMOUNT_CLASS_NAMES: Record<PriceSize, string> = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-lg",
  xl: "text-2xl",
};

const SUFFIX_CLASS_NAMES: Record<PriceSize, string> = {
  sm: "text-xs",
  md: "text-xs",
  lg: "text-sm",
  xl: "text-sm",
};

/**
 * The one way a price is written on the storefront: store currency, visitor
 * locale, tabular digits, muted suffix. Cards use `md`, the product summary
 * `xl`, cart lines `sm`.
 */
export const Price = ({
  amount,
  compareAt,
  per,
  label,
  taxRate,
  taxExempt = false,
  size = "md",
  tone = "default",
  className,
}: PriceProps) => {
  const formatMoney = useFormatMoney();
  const t = useTranslations("common");
  const tax = useStoreTaxSettings();
  const suffix = per ? `/ ${per}` : label;

  const resolveLine = (value: number) =>
    resolvePriceDisplay({
      amount: value,
      displayMode: tax?.displayMode ?? "inclusive",
      taxRate: taxRate !== undefined ? taxRate : tax?.defaultRate,
    });

  // Taxes are active only when the store enables them, the amount is taxable,
  // and the resolved rate is not null.
  const resolution = tax?.enabled && !taxExempt ? resolveLine(amount) : null;
  const hasTaxSplit = resolution !== null && resolution.rate !== null;

  const taxDisplay = (() => {
    if (!resolution || !hasTaxSplit) return null;

    const primary = resolution.storedMode === "gross" ? resolution.gross : resolution.net;
    const secondary = resolution.storedMode === "gross" ? resolution.net : resolution.gross;
    const primaryLabel = resolution.storedMode === "gross" ? t("gross") : t("net");
    const secondaryLabel = resolution.storedMode === "gross" ? t("net") : t("gross");
    const compareValue =
      compareAt != null && compareAt > amount
        ? (() => {
            const compareResolution = resolveLine(compareAt);
            return resolution.storedMode === "gross"
              ? compareResolution.gross
              : compareResolution.net;
          })()
        : null;

    return { primary, secondary, primaryLabel, secondaryLabel, compareValue };
  })();

  const singleCompareAt = compareAt != null && compareAt > amount ? compareAt : null;

  return (
    <span
      className={cn(
        "inline-flex flex-col items-start tabular-nums",
        tone === "primary" ? "text-primary" : "text-foreground",
        className,
      )}
      data-slot="price"
    >
      {taxDisplay ? (
        <>
          <span className="inline-flex flex-wrap items-baseline gap-x-1">
            {taxDisplay.compareValue != null ? (
              <s className={cn("font-normal text-muted-foreground", SUFFIX_CLASS_NAMES[size])}>
                {formatMoney(taxDisplay.compareValue)}
              </s>
            ) : null}
            <data
              value={taxDisplay.primary}
              className={cn("font-semibold tracking-tight", AMOUNT_CLASS_NAMES[size])}
            >
              {formatMoney(taxDisplay.primary)}
            </data>
            <span className={cn("font-normal text-muted-foreground", SUFFIX_CLASS_NAMES[size])}>
              {taxDisplay.primaryLabel}
              {suffix ? ` ${suffix}` : ""}
            </span>
          </span>
          <span
            className={cn(
              "font-normal text-muted-foreground",
              "text-[0.75em] opacity-80 mt-0.5",
            )}
          >
            {formatMoney(taxDisplay.secondary)} {taxDisplay.secondaryLabel}
            {suffix ? ` ${suffix}` : ""}
          </span>
        </>
      ) : (
        <span className="inline-flex flex-wrap items-baseline gap-x-1">
          {singleCompareAt != null ? (
            <s className={cn("font-normal text-muted-foreground", SUFFIX_CLASS_NAMES[size])}>
              {formatMoney(singleCompareAt)}
            </s>
          ) : null}
          <data
            value={amount}
            className={cn("font-semibold tracking-tight", AMOUNT_CLASS_NAMES[size])}
          >
            {formatMoney(amount)}
          </data>
          {suffix ? (
            <span className={cn("font-normal text-muted-foreground", SUFFIX_CLASS_NAMES[size])}>
              {suffix}
            </span>
          ) : null}
        </span>
      )}
    </span>
  );
};
