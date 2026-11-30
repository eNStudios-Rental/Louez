"use client";

import Link from "next/link";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ClipboardList, Clock3, Package, Users } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge, Button, Card, CardContent, Skeleton } from "@louez/ui";

import { useFormatLocale } from "@/hooks/use-format-locale";
import { inventoryAuditsQueries } from "@/lib/queries/inventory-audits.queries";

import { formatInventoryAuditDateTime, formatInventoryAuditScheduledDate } from "./utils";

interface InventoryAuditsListProps {
  canWrite: boolean;
}

export const InventoryAuditsList = ({ canWrite }: InventoryAuditsListProps) => {
  const t = useTranslations("dashboard.products.inventoryReports");
  const { intl: locale } = useFormatLocale();
  const auditsQuery = useQuery(inventoryAuditsQueries.list());
  const audits = auditsQuery.data?.audits ?? [];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("heading")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{t("description")}</p>
        </div>
        {canWrite ? (
          <Button render={<Link href="/dashboard/inventory-audits/new" />}>{t("planNew")}</Button>
        ) : null}
      </div>

      {auditsQuery.isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : auditsQuery.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive"
        >
          {t("listError")}
        </div>
      ) : audits.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed py-16 text-center">
          <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-muted">
            <ClipboardList className="size-8 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
          <p className="text-muted-foreground mt-2 max-w-sm text-sm">{t("emptyDescription")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {audits.map((audit) => {
            const formattedDate = formatInventoryAuditScheduledDate(audit.scheduledDate, locale);

            return (
              <Link
                key={audit.id}
                href={`/dashboard/inventory-audits/${audit.id}`}
                className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="transition-colors hover:border-primary/50">
                  <CardContent className="space-y-3 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <h2 className="truncate font-semibold">
                          {audit.title?.trim() || t("defaultTitle", { date: formattedDate })}
                        </h2>
                        <div className="text-muted-foreground flex items-center gap-2 text-sm">
                          <CalendarDays className="size-4 shrink-0" />
                          <span>
                            {t("scheduledDateLabel")}: {formattedDate}
                          </span>
                        </div>
                        {audit.startedAt ? (
                          <div className="text-muted-foreground flex items-center gap-2 text-sm">
                            <Clock3 className="size-4 shrink-0" />
                            <span>
                              {t("startedAt")}:{" "}
                              {formatInventoryAuditDateTime(audit.startedAt, locale)}
                            </span>
                          </div>
                        ) : null}
                        {audit.completedAt ? (
                          <div className="text-muted-foreground flex items-center gap-2 text-sm">
                            <Clock3 className="size-4 shrink-0" />
                            <span>
                              {t("completedAt")}:{" "}
                              {formatInventoryAuditDateTime(audit.completedAt, locale)}
                            </span>
                          </div>
                        ) : null}
                      </div>
                      <Badge
                        variant={
                          audit.status === "completed"
                            ? "success"
                            : audit.status === "in_progress"
                              ? "progress"
                              : "pending"
                        }
                      >
                        {t(`statuses.${audit.status}`)}
                      </Badge>
                    </div>

                    <div className="grid gap-3 text-sm sm:grid-cols-2">
                      <div className="flex items-start gap-2">
                        <Users className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-muted-foreground">{t("assignees")}</p>
                          <p className="truncate">
                            {audit.assignees
                              .map((member) => member.name || member.email)
                              .join(", ")}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Package className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-muted-foreground">{t("scope")}</p>
                          <div className="flex flex-wrap gap-1">
                            {audit.categories.map((category) => (
                              <Badge key={`category-${category.id}`} variant="outline">
                                {category.name}
                              </Badge>
                            ))}
                            {audit.products.map((product) => (
                              <Badge key={`product-${product.id}`} variant="outline">
                                {product.name}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
