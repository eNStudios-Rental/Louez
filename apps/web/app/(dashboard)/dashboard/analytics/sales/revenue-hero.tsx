"use client";

import { useTranslations } from "next-intl";
import { formatCurrency } from "@louez/utils";
import { DashboardTrendBadge } from "@/components/dashboard/shared/dashboard-trend-badge";
import type { getSalesPaymentStats } from "@/app/(dashboard)/dashboard/analytics/sales/queries";
import type { SalesWindow } from "@/app/(dashboard)/dashboard/analytics/sales/util.sales-window";

interface RevenueHeroProps {
  stats: Awaited<ReturnType<typeof getSalesPaymentStats>>;
  window: SalesWindow;
  formatLocale: string;
  currency?: string;
}

export const RevenueHero = ({
  stats,
  window,
  formatLocale,
  currency = "PLN",
}: RevenueHeroProps) => {
  const t = useTranslations("dashboard.statistics");
  const tCommon = useTranslations("common");
  const periodDateFormat = new Intl.DateTimeFormat(formatLocale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: window.timezone,
  });

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-2xl leading-tight font-bold tracking-tight tabular-nums sm:text-3xl">
          {formatCurrency(stats.periodRevenue, currency, formatLocale)}
        </span>
        <span className="text-muted-foreground text-xs">{tCommon("gross")}</span>
        <DashboardTrendBadge trend={stats.revenueGrowth} />
        {stats.revenueGrowth !== null && (
          <span className="text-muted-foreground text-xs">{t("vsLastPeriod")}</span>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        {periodDateFormat.format(window.start)} – {periodDateFormat.format(window.end)} (
        {window.timezone})
      </p>
      <p className="text-muted-foreground text-sm">
        {t("paymentsCount", { count: stats.periodPaymentCount })} ·{" "}
        {t("avgPaymentInline", {
          amount: formatCurrency(stats.avgPaymentValue, currency, formatLocale),
        })}
      </p>
    </div>
  );
};
