"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge, Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@louez/ui";

interface InventoryAuditScopeGroup {
  id: string | null;
  name: string | null;
  products: { id: string; name: string }[];
}

interface InventoryAuditScopeGroupsProps {
  groups: InventoryAuditScopeGroup[];
}

export const InventoryAuditScopeGroups = ({ groups }: InventoryAuditScopeGroupsProps) => {
  const t = useTranslations("dashboard.products.inventoryReports.detail");

  if (groups.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("emptyScope")}</p>;
  }

  return (
    <div className="w-full space-y-2">
      {groups.map((group) => (
        <Collapsible key={group.id ?? "uncategorized"} className="rounded-md border bg-background">
          <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 p-2 text-start text-sm font-medium hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="min-w-0 truncate">{group.name ?? t("uncategorized")}</span>
            <span className="flex shrink-0 items-center gap-2">
              <Badge variant="outline">{group.products.length}</Badge>
              <ChevronDown aria-hidden="true" className="size-4" />
            </span>
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="flex flex-wrap gap-1 border-t p-2">
              {group.products.map((product) => (
                <Badge key={product.id} variant="outline">
                  {product.name}
                </Badge>
              ))}
            </div>
          </CollapsiblePanel>
        </Collapsible>
      ))}
    </div>
  );
};
