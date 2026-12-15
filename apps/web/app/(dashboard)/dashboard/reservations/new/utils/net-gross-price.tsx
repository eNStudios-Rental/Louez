import { useTranslations } from "next-intl";

import type { ProductTaxSettings, TaxSettings } from "@louez/types";
import {
  cn,
  formatCurrency,
  getEffectiveTaxRate,
  resolvePriceDisplay,
  taxSettingsToConfig,
  type PriceDisplayResolution,
} from "@louez/utils";

export interface ResolveNetGrossDisplayParams {
  amount: number;
  taxSettings?: TaxSettings | null;
  productTaxSettings?: ProductTaxSettings | null;
  /** Explicit effective VAT rate; `null` means no tax applies. */
  vatRate?: number | null;
}

export function resolveNetGrossDisplay({
  amount,
  taxSettings,
  productTaxSettings,
  vatRate,
}: ResolveNetGrossDisplayParams): PriceDisplayResolution {
  const taxConfig = taxSettingsToConfig(taxSettings ?? undefined);
  const displayMode = taxSettings?.displayMode ?? "inclusive";
  const taxRate = taxSettings && !taxSettings.enabled
    ? null
    : vatRate !== undefined
      ? vatRate
      : getEffectiveTaxRate(taxConfig, productTaxSettings ?? undefined);

  return resolvePriceDisplay({ amount, displayMode, taxRate });
}

export interface NetGrossPriceProps {
  amount: number;
  currency: string;
  locale?: string;
  suffix?: string;
  prefix?: string;
  taxSettings?: TaxSettings | null;
  productTaxSettings?: ProductTaxSettings | null;
  /** Explicit effective VAT rate; `null` means no tax applies. */
  vatRate?: number | null;
  align?: "left" | "right";
  size?: "sm" | "md" | "lg";
  netClassName?: string;
  grossClassName?: string;
  className?: string;
}

export const NetGrossPrice = ({
  amount,
  currency,
  locale,
  suffix = "",
  prefix = "",
  taxSettings,
  productTaxSettings,
  vatRate,
  align = "right",
  size = "md",
  netClassName,
  grossClassName,
  className,
}: NetGrossPriceProps) => {
  const tCommon = useTranslations("common");
  const resolved = resolveNetGrossDisplay({
    amount,
    taxSettings,
    productTaxSettings,
    vatRate,
  });
  const showSplit = resolved.rate !== null;
  const storedIsGross = resolved.storedMode === "gross";
  const primaryAmount = storedIsGross ? resolved.gross : resolved.net;
  const secondaryAmount = storedIsGross ? resolved.net : resolved.gross;
  const primaryLabel = storedIsGross ? tCommon("gross") : tCommon("net");
  const secondaryLabel = storedIsGross ? tCommon("net") : tCommon("gross");

  if (!showSplit) {
    return (
      <span
        className={cn(
          "inline-flex leading-tight tabular-nums",
          align === "right" ? "items-end text-right" : "items-start text-left",
          size === "lg"
            ? "text-base font-bold sm:text-lg"
            : size === "sm"
              ? "text-xs font-semibold"
              : "text-sm font-semibold",
          netClassName,
          className,
        )}
      >
        {prefix}
        {formatCurrency(amount, currency, locale)}
        {suffix}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex flex-col leading-tight tabular-nums",
        align === "right" ? "items-end text-right" : "items-start text-left",
        className,
      )}
    >
      <span
        className={cn(
          size === "lg"
            ? "text-base font-bold sm:text-lg"
            : size === "sm"
              ? "text-xs font-semibold"
              : "text-sm font-semibold",
          storedIsGross ? grossClassName : netClassName,
        )}
      >
        {prefix}
        {formatCurrency(primaryAmount, currency, locale)}
        {suffix} {primaryLabel}
      </span>
      <span
        className={cn(
          "font-normal text-muted-foreground",
          size === "lg" ? "text-xs" : "text-[11px]",
          storedIsGross ? netClassName : grossClassName,
        )}
      >
        {prefix}
        {formatCurrency(secondaryAmount, currency, locale)}
        {suffix} {secondaryLabel}
      </span>
    </span>
  );
};
