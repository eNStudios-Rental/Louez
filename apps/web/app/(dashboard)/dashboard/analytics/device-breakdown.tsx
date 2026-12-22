"use client";

import { useState } from "react";

import { ChevronDown, Tablet } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@louez/ui";
import { BotIcon, HelpCircleIcon, MobileIcon, MonitorIcon } from "@louez/ui/icons";
import { cn } from "@louez/utils";

import {
  DASHBOARD_ACCENT_FILL,
  type DashboardAccent,
} from "@/components/dashboard/shared/dashboard-accent";
import { DashboardEmptyState } from "@/components/dashboard/shared/dashboard-empty-state";
import {
  DEVICE_TYPES,
  type BrowserType,
  type DeviceOs,
  type DeviceType,
} from "@/lib/analytics/device";

import { DeviceDetailList } from "./device-detail-list";

export type DeviceStats = Record<DeviceType, number>;

export interface DeviceBreakdownEntry<K extends string> {
  key: K;
  visitors: number;
}

export interface DeviceBreakdownDetail {
  browser: DeviceBreakdownEntry<BrowserType>[];
  os: DeviceBreakdownEntry<DeviceOs>[];
}

export type DeviceBreakdownDetails = Record<DeviceType, DeviceBreakdownDetail>;

const DEVICE_ACCENTS: Record<DeviceType, DashboardAccent> = {
  mobile: "progress",
  desktop: "success",
  tablet: "pending",
  bot: "review",
  other: "neutral",
};

const DEVICE_ICONS = {
  mobile: MobileIcon,
  desktop: MonitorIcon,
  tablet: Tablet,
  bot: BotIcon,
  other: HelpCircleIcon,
};

interface DeviceBreakdownProps {
  data: DeviceStats;
  details: DeviceBreakdownDetails;
  className?: string;
}

type DetailTab = "browser" | "os";

export const DeviceBreakdown = ({ data, details, className }: DeviceBreakdownProps) => {
  const t = useTranslations("dashboard.analytics");
  const [expandedDevice, setExpandedDevice] = useState<DeviceType | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("browser");
  const deviceValues = DEVICE_TYPES.map((key) => ({
    key,
    value: Number(data[key]) || 0,
  }));
  const total = deviceValues.reduce((sum, device) => sum + device.value, 0);

  if (total === 0) {
    return (
      <DashboardEmptyState icon={MonitorIcon} description={t("noData")} className={className} />
    );
  }

  const devices = deviceValues
    .map(({ key, value }) => ({
      key,
      label: t(key),
      value,
      percentage: Math.round((value / total) * 100),
      icon: DEVICE_ICONS[key],
      accent: DEVICE_ACCENTS[key],
    }))
    .sort((a, b) => b.value - a.value);

  return (
    <div className={cn("space-y-4", className)}>
      <div className="bg-muted flex h-2.5 w-full overflow-hidden rounded-full">
        {devices.map((device) => (
          <div
            key={device.key}
            className={cn(
              "h-full transition-all duration-500",
              DASHBOARD_ACCENT_FILL[device.accent],
            )}
            style={{ width: `${device.percentage}%` }}
          />
        ))}
      </div>

      <div className="space-y-1">
        {devices.map((device) => {
          const deviceDetails = details[device.key];

          return (
            <Collapsible
              key={device.key}
              open={expandedDevice === device.key}
              onOpenChange={(open) => setExpandedDevice(open ? device.key : null)}
            >
              <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 rounded-md py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-2.5 shrink-0 rounded-full",
                      DASHBOARD_ACCENT_FILL[device.accent],
                    )}
                  />
                  <device.icon className="text-muted-foreground size-4 shrink-0" />
                  <span className="truncate text-sm">{device.label}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-sm">
                  <span className="font-medium tabular-nums">{device.value.toLocaleString()}</span>
                  <span className="text-muted-foreground tabular-nums">
                    ({device.percentage}%)
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0 transition-transform group-data-panel-open:rotate-180"
                  />
                </div>
              </CollapsibleTrigger>

              <CollapsiblePanel>
                <div className="pt-1 pb-2 pl-4">
                  <Tabs
                    value={detailTab}
                    onValueChange={(value) =>
                      setDetailTab(value === "os" ? "os" : "browser")
                    }
                  >
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTab value="browser" className="min-w-0">
                        <span className="truncate">{t("deviceDetails.browser")}</span>
                      </TabsTab>
                      <TabsTab value="os" className="min-w-0">
                        <span className="truncate">{t("deviceDetails.os")}</span>
                      </TabsTab>
                    </TabsList>

                    <TabsPanel value="browser" className="pt-2">
                      <DeviceDetailList kind="browser" entries={deviceDetails.browser} />
                    </TabsPanel>

                    <TabsPanel value="os" className="pt-2">
                      <DeviceDetailList kind="os" entries={deviceDetails.os} />
                    </TabsPanel>
                  </Tabs>
                </div>
              </CollapsiblePanel>
            </Collapsible>
          );
        })}
      </div>
    </div>
  );
};
