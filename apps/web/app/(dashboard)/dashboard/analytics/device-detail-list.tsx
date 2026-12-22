"use client";

import { useTranslations } from "next-intl";

interface DeviceDetailListProps {
  kind: "browser" | "os";
  entries: Array<{ key: string; visitors: number }>;
}

export const DeviceDetailList = ({ kind, entries }: DeviceDetailListProps) => {
  const t = useTranslations("dashboard.analytics");

  if (entries.length === 0) {
    return <p className="text-muted-foreground text-xs">{t("noData")}</p>;
  }

  const total = entries.reduce((sum, entry) => sum + entry.visitors, 0);
  const labelPrefix =
    kind === "browser" ? "deviceDetails.browserTypes" : "deviceDetails.osTypes";

  return (
    <div className="space-y-1.5">
      {entries.map((entry) => {
        const percentage = total > 0 ? Math.round((entry.visitors / total) * 100) : 0;

        return (
          <div key={entry.key} className="flex items-center justify-between gap-3 text-xs">
            <span className="truncate">{t(`${labelPrefix}.${entry.key}`)}</span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="font-medium tabular-nums">{entry.visitors.toLocaleString()}</span>
              <span className="text-muted-foreground tabular-nums">({percentage}%)</span>
            </span>
          </div>
        );
      })}
    </div>
  );
};
