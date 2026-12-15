"use client";

import type { ReactElement } from "react";

import { useTranslations } from "next-intl";

import type { ProductTaxSettings, TaxSettings } from "@louez/types";
import { formatCurrency, resolvePriceDisplay } from "@louez/utils";

import { useFormatLocale } from "@/hooks/use-format-locale";

export interface PriceTaxHintProps {
  amount: number;
  currency: string;
  storeTaxSettings?: TaxSettings;
  taxSettings?: ProductTaxSettings | null;
  priceNegotiable?: boolean;
}

/**
 * Shows the net/gross pair derived from the amount being typed, so the
 * merchant can tell which unit the price input expects.
 */
export function PriceTaxHint({
  amount,
  currency,
  storeTaxSettings,
  taxSettings,
  priceNegotiable = false,
}: PriceTaxHintProps): ReactElement | null {
  const t = useTranslations("dashboard.products.form");
  const { intl: formatLocale } = useFormatLocale();

  if (priceNegotiable || !Number.isFinite(amount) || amount <= 0) return null;
  if (!storeTaxSettings?.enabled) return null;

  const rate =
    taxSettings?.inheritFromStore === false
      ? (taxSettings.customRate ?? storeTaxSettings.defaultRate)
      : storeTaxSettings.defaultRate;
  const displayMode = storeTaxSettings.displayMode ?? "inclusive";
  const resolution = resolvePriceDisplay({ amount, displayMode, taxRate: rate });

  if (resolution.rate === null) return null;

  const net = formatCurrency(resolution.net, currency, formatLocale);
  const gross = formatCurrency(resolution.gross, currency, formatLocale);

  return (
    <p className="text-muted-foreground text-xs tabular-nums">
      {displayMode === "exclusive"
        ? t("vatPreviewNet", { net, gross, rate: resolution.rate })
        : t("vatPreviewGross", { gross, net, rate: resolution.rate })}
    </p>
  );
}
