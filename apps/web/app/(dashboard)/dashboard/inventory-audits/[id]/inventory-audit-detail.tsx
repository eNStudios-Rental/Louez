"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Clock3,
  Package,
  Trash2,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  Input,
  Skeleton,
  toastManager,
} from "@louez/ui";

import { ProductImage } from "@/components/product/product-image";
import { useFormatLocale } from "@/hooks/use-format-locale";
import { useDebounce } from "@/hooks/use-debounce";
import { inventoryAuditsQueries } from "@/lib/queries/inventory-audits.queries";
import { orpc } from "@/lib/orpc/react";

import { InventoryAuditRecordRow } from "./inventory-audit-record-row";
import { InventoryAuditScopeGroups } from "../inventory-audit-scope-groups";
import {
  findInventoryAuditRecordMatches,
  partitionInventoryAuditProducts,
  formatInventoryAuditDateTime,
  formatInventoryAuditScheduledDate,
} from "../utils";

interface InventoryAuditDetailProps {
  auditId: string;
  canWrite: boolean;
  canDelete: boolean;
}

export const InventoryAuditDetail = ({
  auditId,
  canWrite,
  canDelete,
}: InventoryAuditDetailProps) => {
  const t = useTranslations("dashboard.products.inventoryReports");
  const tDetail = useTranslations("dashboard.products.inventoryReports.detail");
  const tCommon = useTranslations("common");
  const tProductForm = useTranslations("dashboard.products.form");
  const { intl: locale } = useFormatLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [openProductId, setOpenProductId] = useState<string | null>(null);
  const [identifierSearch, setIdentifierSearch] = useState("");
  const [lookupStatus, setLookupStatus] = useState<"notFound" | "ambiguous" | null>(null);
  const [highlightedRecordId, setHighlightedRecordId] = useState<string | null>(null);
  const debouncedIdentifier = useDebounce(identifierSearch, 250);
  const detailQuery = useQuery(inventoryAuditsQueries.detail(auditId));
  const audit = detailQuery.data;

  useEffect(() => {
    const identifier = debouncedIdentifier.trim();
    if (!identifier || !audit) {
      setLookupStatus(null);
      if (!identifier) setHighlightedRecordId(null);
      return;
    }

    const matches = findInventoryAuditRecordMatches(audit.products, identifier);
    if (matches.length === 0) {
      setLookupStatus("notFound");
      return;
    }
    if (matches.length > 1) {
      setLookupStatus("ambiguous");
      return;
    }

    const [match] = matches;
    if (!match) return;
    setLookupStatus(null);
    setOpenProductId(match.productId);
    setHighlightedRecordId(match.recordId);
  }, [audit, debouncedIdentifier]);

  useEffect(() => {
    if (!highlightedRecordId) return;
    if (!openProductId) return;

    const scrollToRecord = () => {
      document
        .getElementById(`inventory-audit-record-${highlightedRecordId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    const panel = document.getElementById(`inventory-audit-panel-${openProductId}`);
    if (!panel) return;

    const handleTransitionEnd = (event: TransitionEvent) => {
      if (event.target === panel && event.propertyName === "height") scrollToRecord();
    };
    panel.addEventListener("transitionend", handleTransitionEnd);
    const scrollTimeoutId = window.setTimeout(scrollToRecord, 250);
    const highlightTimeoutId = window.setTimeout(() => setHighlightedRecordId(null), 2500);

    return () => {
      panel.removeEventListener("transitionend", handleTransitionEnd);
      window.clearTimeout(scrollTimeoutId);
      window.clearTimeout(highlightTimeoutId);
    };
  }, [highlightedRecordId, openProductId]);

  const invalidateAudits = async () =>
    queryClient.invalidateQueries({
      queryKey: orpc.dashboard.inventoryAudits.key(),
    });

  const startMutation = useMutation({
    ...inventoryAuditsQueries.start(),
    onSuccess: async () => {
      await invalidateAudits();
      toastManager.add({ title: tDetail("started"), type: "success" });
    },
    onError: () => toastManager.add({ title: tDetail("startError"), type: "error" }),
  });

  const updateRecordMutation = useMutation({
    ...inventoryAuditsQueries.updateRecord(),
    onSuccess: invalidateAudits,
  });

  const completeMutation = useMutation({
    ...inventoryAuditsQueries.complete(),
    onSuccess: async () => {
      setCompleteDialogOpen(false);
      await invalidateAudits();
      toastManager.add({ title: tDetail("completed"), type: "success" });
    },
    onError: () => toastManager.add({ title: tDetail("completeError"), type: "error" }),
  });

  const deleteMutation = useMutation({
    ...inventoryAuditsQueries.remove(),
    onSuccess: async () => {
      setDeleteDialogOpen(false);
      await invalidateAudits();
      toastManager.add({ title: tDetail("deleted"), type: "success" });
      router.push("/dashboard/inventory-audits");
      router.refresh();
    },
    onError: () => toastManager.add({ title: tDetail("deleteError"), type: "error" }),
  });

  const updateRecord = useCallback(
    async (
      recordId: string,
      changes: {
        condition?: "good" | "worn" | "damaged" | "missing" | null;
        notes?: string | null;
        photoUrls?: string[];
        checked?: boolean;
      },
    ) => {
      try {
        await updateRecordMutation.mutateAsync({ auditId, recordId, ...changes });
      } catch (error: unknown) {
        toastManager.add({ title: tDetail("updateError"), type: "error" });
        throw error;
      }
    },
    [auditId, tDetail, updateRecordMutation.mutateAsync],
  );

  if (detailQuery.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-48" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)]">
          <Skeleton className="h-[32rem] rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    );
  }

  if (detailQuery.isError || !audit) {
    return (
      <div className="space-y-4">
        <Button variant="outline" render={<Link href="/dashboard/inventory-audits" />}>
          <ArrowLeft aria-hidden="true" />
          {tDetail("cancel")}
        </Button>
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive"
        >
          {tDetail("loadError")}
        </p>
      </div>
    );
  }

  const formattedDate = formatInventoryAuditScheduledDate(audit.scheduledDate, locale);
  const checkedCount = audit.products.reduce(
    (total, product) =>
      total + product.records.filter((record) => record.checkedAt !== null).length,
    0,
  );
  const totalCount = audit.products.reduce((total, product) => total + product.records.length, 0);
  const remainingCount = totalCount - checkedCount;
  const auditTitle = audit.title?.trim() || t("defaultTitle", { date: formattedDate });

  const statusLabel = t(`statuses.${audit.status}`);
  const statusVariant =
    audit.status === "completed"
      ? "success"
      : audit.status === "in_progress"
        ? "progress"
        : "pending";
  const modeName = (stockKind: "consumable" | "untracked") =>
    stockKind === "consumable"
      ? tProductForm("stockKindConsumable")
      : tProductForm("stockKindUntracked");
  const { unchecked: uncheckedProducts, checked: checkedProducts } =
    partitionInventoryAuditProducts(audit.products);
  const renderAuditProduct = (product: (typeof audit.products)[number]) => {
    const productChecked = product.records.filter((record) => record.checkedAt !== null).length;
    const productTotal = product.records.length;

    return (
      <Collapsible
        key={product.id}
        open={openProductId === product.id}
        onOpenChange={(open) => setOpenProductId(open ? product.id : null)}
        className="overflow-hidden rounded-xl border bg-background"
      >
        <div className="flex items-center gap-3 p-3 sm:p-4">
          <ProductImage
            src={product.productImage ?? undefined}
            alt=""
            sizes="56px"
            containerClassName="w-14 shrink-0 rounded-md"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{product.productName}</p>
            {audit.status !== "pending" && product.stockKind === "returnable" ? (
              <p className="text-muted-foreground text-sm">
                {tDetail("progress", { checked: productChecked, total: productTotal })}
              </p>
            ) : null}
          </div>
          <CollapsibleTrigger
            aria-label={product.productName}
            className="text-muted-foreground hover:text-foreground inline-flex size-9 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronDown aria-hidden="true" className="size-4" />
          </CollapsibleTrigger>
        </div>
        <CollapsiblePanel id={`inventory-audit-panel-${product.id}`}>
          {product.stockKind === "returnable" && !product.trackUnits ? (
            <p className="text-muted-foreground border-t px-3 py-2 text-xs sm:px-4">
              {tDetail("untrackedItems")}
            </p>
          ) : product.stockKind !== "returnable" ? (
            <p className="text-muted-foreground border-t px-3 py-2 text-xs sm:px-4">
              {tDetail("otherStockMode", { mode: modeName(product.stockKind) })}
            </p>
          ) : null}

          {product.records.length === 0 ? (
            <p className="text-muted-foreground border-t p-3 text-sm sm:p-4">
              {tDetail("noRecords")}
            </p>
          ) : (
            product.records.map((record) => (
              <InventoryAuditRecordRow
                key={record.id}
                record={record}
                editable={canWrite && audit.status === "in_progress"}
                highlighted={highlightedRecordId === record.id}
                onUpdate={updateRecord}
              />
            ))
          )}
        </CollapsiblePanel>
      </Collapsible>
    );
  };

  return (
    <div className="space-y-4 pb-32 sm:space-y-6">
      <Button variant="outline" render={<Link href="/dashboard/inventory-audits" />}>
        <ArrowLeft aria-hidden="true" />
        {tDetail("cancel")}
      </Button>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList aria-hidden="true" className="size-4" />
              {tDetail("productsTitle")}
            </CardTitle>
            {audit.status !== "pending" ? (
              <CardDescription>
                {tDetail("progress", { checked: checkedCount, total: totalCount })}
              </CardDescription>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-3">
            {audit.status === "pending" ? (
              <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
                {tDetail("startInstructions")}
              </p>
            ) : null}

            {audit.products.length === 0 ? (
              audit.status !== "pending" ? (
                <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
                  {tDetail("noRecords")}
                </p>
              ) : null
            ) : (
              <>
                {uncheckedProducts.map(renderAuditProduct)}
                {checkedProducts.length > 0 ? (
                  <>
                    <div className="flex items-center gap-3 py-2">
                      <div aria-hidden="true" className="h-px flex-1 bg-border" />
                      <h3 className="text-muted-foreground text-xs font-medium">
                        {tDetail("checkedItems")}
                      </h3>
                      <div aria-hidden="true" className="h-px flex-1 bg-border" />
                    </div>
                    {checkedProducts.map(renderAuditProduct)}
                  </>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="break-words text-base">{auditTitle}</CardTitle>
            <div>
              <Badge variant={statusVariant}>{statusLabel}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-start gap-2 text-sm">
              <CalendarDays
                aria-hidden="true"
                className="text-muted-foreground mt-0.5 size-4 shrink-0"
              />
              <div>
                <p className="text-muted-foreground">{t("scheduledDateLabel")}</p>
                <p>{formattedDate}</p>
              </div>
            </div>

            {audit.startedAt ? (
              <div className="flex items-start gap-2 text-sm">
                <Clock3
                  aria-hidden="true"
                  className="text-muted-foreground mt-0.5 size-4 shrink-0"
                />
                <div>
                  <p className="text-muted-foreground">{t("startedAt")}</p>
                  <p>{formatInventoryAuditDateTime(audit.startedAt, locale)}</p>
                </div>
              </div>
            ) : null}

            {audit.completedAt ? (
              <div className="flex items-start gap-2 text-sm">
                <Clock3
                  aria-hidden="true"
                  className="text-muted-foreground mt-0.5 size-4 shrink-0"
                />
                <div>
                  <p className="text-muted-foreground">{t("completedAt")}</p>
                  <p>{formatInventoryAuditDateTime(audit.completedAt, locale)}</p>
                </div>
              </div>
            ) : null}

            <div className="flex items-start gap-2 text-sm">
              <Users aria-hidden="true" className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <div className="min-w-0">
                <p className="text-muted-foreground">{t("assignees")}</p>
                <p className="break-words">
                  {audit.assignees.map((member) => member.name || member.email).join(", ")}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 text-sm">
              <Package
                aria-hidden="true"
                className="text-muted-foreground mt-0.5 size-4 shrink-0"
              />
              <div className="min-w-0 space-y-2">
                <p className="text-muted-foreground">{t("scope")}</p>
                <InventoryAuditScopeGroups groups={audit.scopeGroups} />
              </div>
            </div>

            {canWrite && audit.status === "pending" ? (
              <Button
                className="w-full"
                disabled={startMutation.isPending}
                onClick={() => startMutation.mutate({ auditId })}
              >
                <Check aria-hidden="true" />
                {startMutation.isPending ? tDetail("starting") : tDetail("start")}
              </Button>
            ) : null}

            {canWrite && audit.status === "in_progress" ? (
              <Button className="w-full" onClick={() => setCompleteDialogOpen(true)}>
                {tDetail("complete")}
              </Button>
            ) : null}

            {canDelete ? (
              <Button
                className="w-full"
                variant="destructive"
                onClick={() => setDeleteDialogOpen(true)}
              >
                <Trash2 aria-hidden="true" />
                {tDetail("deleteAction")}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card className="fixed bottom-2 right-2 z-50 w-[calc(100vw-1rem)] shadow-lg sm:bottom-4 sm:right-4 sm:w-80">
        <CardContent className="space-y-2 p-3">
          <label htmlFor="inventory-audit-identifier" className="text-sm font-medium">
            {tDetail("identifierLabel")}
          </label>
          <Input
            id="inventory-audit-identifier"
            value={identifierSearch}
            autoComplete="off"
            onClick={(event) => event.currentTarget.select()}
            onChange={(event) => {
              setIdentifierSearch(event.target.value);
              setLookupStatus(null);
            }}
            placeholder={tDetail("identifierPlaceholder")}
          />
          {lookupStatus ? (
            <p role="status" className="text-muted-foreground text-xs">
              {tDetail(`lookup.${lookupStatus}`)}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <AlertDialog open={completeDialogOpen} onOpenChange={setCompleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tDetail("completeTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tDetail("completeWarning", { remaining: remainingCount })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>
              {tDetail("cancel")}
            </AlertDialogClose>
            <Button
              variant="destructive"
              disabled={completeMutation.isPending || updateRecordMutation.isPending}
              onClick={() => completeMutation.mutate({ auditId })}
            >
              {completeMutation.isPending ? tDetail("completing") : tDetail("confirmComplete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!deleteMutation.isPending) setDeleteDialogOpen(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tDetail("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{tDetail("deleteDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose
              render={<Button variant="outline" disabled={deleteMutation.isPending} />}
            >
              {tCommon("cancel")}
            </AlertDialogClose>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate({ auditId })}
            >
              {deleteMutation.isPending ? tDetail("deleting") : tDetail("deleteAction")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
