"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useState } from "react";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, LoaderCircle, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { z } from "zod";

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Label,
  Skeleton,
  toastManager,
} from "@louez/ui";
import { cn } from "@louez/utils";

import { RootError } from "@/components/form/root-error";
import { useAppForm } from "@/hooks/form/form";
import { useDebounce } from "@/hooks/use-debounce";
import { categoriesQueries } from "@/lib/queries/categories.queries";
import { inventoryAuditsQueries } from "@/lib/queries/inventory-audits.queries";
import { orpc } from "@/lib/orpc/react";

import { mergeInventoryAuditSelections } from "../utils";

interface SelectedProduct {
  id: string;
  name: string;
  hasRecords: boolean;
}

interface InventoryAuditFormValues {
  title: string;
  scheduledDate: string;
  assigneeIds: string[];
  productIds: string[];
  categoryIds: string[];
}

function getLocalDateInputValue() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const InventoryAuditCreateForm = () => {
  const t = useTranslations("dashboard.products.inventoryReports");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [productSearch, setProductSearch] = useState("");
  const [selectedProducts, setSelectedProducts] = useState<SelectedProduct[]>([]);
  const debouncedProductSearch = useDebounce(productSearch.trim(), 250);
  const membersQuery = useQuery(inventoryAuditsQueries.members());
  const categoriesQuery = useQuery(categoriesQueries.list());
  const productsQuery = useQuery({
    ...inventoryAuditsQueries.searchProducts(debouncedProductSearch),
    enabled: debouncedProductSearch.length > 0,
  });

  const defaultValues: InventoryAuditFormValues = {
    title: "",
    scheduledDate: getLocalDateInputValue(),
    assigneeIds: [],
    productIds: [],
    categoryIds: [],
  };

  const formSchema = z.object({
    title: z.string().max(255),
    scheduledDate: z.string().min(1, t("form.dateRequired")),
    assigneeIds: z.array(z.string()).min(1, t("form.assigneesRequired")),
    productIds: z.array(z.string()).min(1, t("form.scopeRequired")),
    categoryIds: z.array(z.string()),
  });

  const createMutation = useMutation({
    ...inventoryAuditsQueries.create(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.dashboard.inventoryAudits.list.key(),
      });
      toastManager.add({ title: t("created"), type: "success" });
      router.push("/dashboard/inventory-audits");
    },
    onError: () => {
      toastManager.add({ title: tErrors("generic"), type: "error" });
    },
  });

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: {
      onSubmit: formSchema,
    },
    onSubmitInvalid: () => {
      window.setTimeout(() => {
        const firstInvalidElement = document.querySelector<HTMLElement>(
          '[aria-invalid="true"], [data-invalid="true"]',
        );
        if (!firstInvalidElement) return;

        firstInvalidElement.scrollIntoView({ behavior: "smooth", block: "center" });
        const focusTarget =
          firstInvalidElement.matches("input, button, [tabindex]") ||
          firstInvalidElement.tabIndex >= 0
            ? firstInvalidElement
            : firstInvalidElement.querySelector<HTMLElement>("input, button, [tabindex]");
        focusTarget?.focus({ preventScroll: true });
      }, 50);
    },
    onSubmit: async ({ value }) => {
      await createMutation.mutateAsync(value);
    },
  });

  const notifySkippedProducts = (products: readonly SelectedProduct[]) => {
    if (products.length === 0) return;

    toastManager.add({
      title: t("detail.noRecords"),
      description: products
        .slice(0, 3)
        .map((product) => product.name)
        .join(", "),
      type: "error",
    });
  };

  const allProductsMutation = useMutation({
    mutationFn: () => queryClient.fetchQuery(inventoryAuditsQueries.allProducts()),
    onSuccess: (products) => {
      const eligibleProducts = products.filter((product) => product.hasRecords);
      notifySkippedProducts(products.filter((product) => !product.hasRecords));

      if (products.length > 5000) {
        toastManager.add({ title: t("form.allProductsLimit"), type: "error" });
        return;
      }

      setSelectedProducts((current) => mergeInventoryAuditSelections(current, eligibleProducts));
      form.setFieldValue("productIds", (current) => [
        ...new Set([...current, ...eligibleProducts.map((product) => product.id)]),
      ]);
    },
    onError: () => {
      toastManager.add({ title: t("form.productsError"), type: "error" });
    },
  });

  const categoryProductsMutation = useMutation({
    mutationFn: (categoryId: string) =>
      queryClient.fetchQuery(inventoryAuditsQueries.categoryProducts(categoryId)),
    onSuccess: (products) => {
      const eligibleProducts = products.filter((product) => product.hasRecords);
      notifySkippedProducts(products.filter((product) => !product.hasRecords));
      if (eligibleProducts.length === 0) return;

      const mergedProductIds = new Set([
        ...form.getFieldValue("productIds"),
        ...eligibleProducts.map((product) => product.id),
      ]);
      if (mergedProductIds.size > 5000) {
        toastManager.add({ title: t("form.allProductsLimit"), type: "error" });
        return;
      }

      const addedCount = eligibleProducts.filter(
        (product) => !form.getFieldValue("productIds").includes(product.id),
      ).length;
      setSelectedProducts((current) => mergeInventoryAuditSelections(current, eligibleProducts));
      form.setFieldValue("productIds", [...mergedProductIds]);
      if (addedCount > 0) {
        toastManager.add({
          title: t("form.categoryProductsAdded", { count: addedCount }),
          type: "success",
        });
      }
    },
    onError: () => {
      toastManager.add({ title: t("form.categoriesError"), type: "error" });
    },
  });

  const removeProduct = (productId: string) => {
    form.setFieldValue("productIds", (current) => current.filter((id) => id !== productId));
    setSelectedProducts((current) => current.filter((product) => product.id !== productId));
  };

  const mutationError = createMutation.error;
  const submitError = mutationError
    ? mutationError.message.startsWith("errors.")
      ? tErrors(mutationError.message.replace(/^errors\./, ""))
      : tErrors("generic")
    : null;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="space-y-3">
        <Button
          variant="outline"
          render={<Link href="/dashboard/inventory-audits" />}
          className="w-fit"
        >
          <ArrowLeft aria-hidden="true" />
          {t("form.cancel")}
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("form.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("form.description")}</p>
        </div>
      </div>

      <form.AppForm>
        <form.Form className="space-y-6" formName="inventory-audit-create">
          <RootError error={submitError} />

          <Card>
            <CardHeader>
              <CardTitle>{t("form.detailsTitle")}</CardTitle>
              <CardDescription>{t("form.detailsDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <form.AppField name="title">
                  {(field) => (
                    <field.Input label={t("form.name")} placeholder={t("form.namePlaceholder")} />
                  )}
                </form.AppField>
              </div>

              <form.Field name="scheduledDate">
                {(field) => (
                  <div className="space-y-2" data-invalid={field.state.meta.errors.length > 0}>
                    <Label htmlFor={field.name}>{t("form.date")} *</Label>
                    <Input
                      id={field.name}
                      type="date"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                      aria-invalid={field.state.meta.errors.length > 0}
                    />
                    {field.state.meta.errors[0] ? (
                      <p className="text-destructive text-sm">
                        {field.state.meta.errors[0].message}
                      </p>
                    ) : null}
                  </div>
                )}
              </form.Field>

              <form.Field name="assigneeIds">
                {(field) => (
                  <div
                    className="space-y-2 sm:col-span-2"
                    data-invalid={field.state.meta.errors.length > 0}
                    tabIndex={-1}
                  >
                    <Label>{t("form.assignees")} *</Label>
                    {membersQuery.isPending ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Skeleton className="h-10" />
                        <Skeleton className="h-10" />
                      </div>
                    ) : membersQuery.isError ? (
                      <p role="alert" className="text-destructive text-sm">
                        {t("form.membersError")}
                      </p>
                    ) : membersQuery.data?.length ? (
                      <div className="grid max-h-52 gap-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
                        {membersQuery.data.map((member) => (
                          <label
                            key={member.id}
                            className="flex cursor-pointer items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={field.state.value.includes(member.id)}
                              onCheckedChange={(checked) => {
                                field.handleChange(
                                  checked
                                    ? [...field.state.value, member.id]
                                    : field.state.value.filter((id) => id !== member.id),
                                );
                              }}
                            />
                            <span className="min-w-0 truncate">{member.name || member.email}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="text-muted-foreground text-sm">{t("form.noMembers")}</p>
                    )}
                    {field.state.meta.errors[0] ? (
                      <p className="text-destructive text-sm">
                        {field.state.meta.errors[0].message}
                      </p>
                    ) : null}
                  </div>
                )}
              </form.Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("form.scopeTitle")}</CardTitle>
              <CardDescription>{t("form.scopeDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div
                id="inventory-audit-scope"
                className="space-y-3"
                data-invalid={(form.state.fieldMeta.productIds?.errors?.length ?? 0) > 0}
                tabIndex={-1}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="inventory-product-search">{t("form.products")}</Label>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={allProductsMutation.isPending}
                        onClick={() => allProductsMutation.mutate()}
                      >
                        {allProductsMutation.isPending ? (
                          <LoaderCircle className="size-4 animate-spin" />
                        ) : null}
                        {t("form.addAll")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={selectedProducts.length === 0}
                        onClick={() => {
                          setSelectedProducts([]);
                          form.setFieldValue("productIds", []);
                          form.setFieldValue("categoryIds", []);
                        }}
                      >
                        {t("form.removeAll")}
                      </Button>
                    </div>
                  </div>
                  <div className="relative">
                    <Search className="text-muted-foreground absolute start-3 top-1/2 size-4 -translate-y-1/2" />
                    <Input
                      id="inventory-product-search"
                      className="ps-9"
                      value={productSearch}
                      onChange={(event) => setProductSearch(event.target.value)}
                      placeholder={t("form.searchProducts")}
                    />
                  </div>

                  {selectedProducts.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedProducts.map((product) => (
                        <Badge key={product.id} variant="outline" className="gap-1">
                          {product.name}
                          <button
                            type="button"
                            aria-label={t("form.removeProduct", { name: product.name })}
                            onClick={() => removeProduct(product.id)}
                            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <X className="size-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  {productSearch.trim().length > 0 ? (
                    <div className="max-h-52 overflow-y-auto rounded-lg border p-2">
                      {productsQuery.isFetching ? (
                        <div className="text-muted-foreground flex items-center gap-2 p-2 text-sm">
                          <LoaderCircle className="size-4 animate-spin" />
                          {t("form.searchingProducts")}
                        </div>
                      ) : productsQuery.isError ? (
                        <p role="alert" className="text-destructive p-2 text-sm">
                          {t("form.productsError")}
                        </p>
                      ) : productsQuery.data?.length ? (
                        <div className="space-y-1">
                          {productsQuery.data.map((product) => (
                            <form.Field key={product.id} name="productIds">
                              {(field) => {
                                const isSelected = field.state.value.includes(product.id);
                                return (
                                  <button
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() => {
                                      if (isSelected) {
                                        removeProduct(product.id);
                                      } else if (!product.hasRecords) {
                                        notifySkippedProducts([product]);
                                      } else {
                                        field.handleChange([
                                          ...new Set([...field.state.value, product.id]),
                                        ]);
                                        setSelectedProducts((current) =>
                                          mergeInventoryAuditSelections(current, [product]),
                                        );
                                      }
                                    }}
                                    className={cn(
                                      "flex w-full items-center gap-2 rounded-md p-2 text-start text-sm hover:bg-muted",
                                      isSelected && "bg-muted",
                                    )}
                                  >
                                    <Check
                                      className={cn("size-4 shrink-0", !isSelected && "opacity-0")}
                                    />
                                    <span className="min-w-0 flex-1 truncate">{product.name}</span>
                                  </button>
                                );
                              }}
                            </form.Field>
                          ))}
                        </div>
                      ) : (
                        <p className="text-muted-foreground p-2 text-sm">{t("form.noProducts")}</p>
                      )}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label>{t("form.categories")}</Label>
                  {categoriesQuery.isPending ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Skeleton className="h-12" />
                      <Skeleton className="h-12" />
                    </div>
                  ) : categoriesQuery.isError ? (
                    <p role="alert" className="text-destructive text-sm">
                      {t("form.categoriesError")}
                    </p>
                  ) : categoriesQuery.data?.length ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {categoriesQuery.data.map((category) => {
                        const isAdding =
                          categoryProductsMutation.isPending &&
                          categoryProductsMutation.variables === category.id;
                        return (
                          <div
                            key={category.id}
                            className="flex items-center justify-between gap-3 rounded-lg border p-3"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{category.name}</p>
                              <p className="text-muted-foreground text-xs">
                                {t("form.categoryProductCount", {
                                  count: category.productCount ?? 0,
                                })}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={
                                categoryProductsMutation.isPending ||
                                (category.productCount ?? 0) === 0
                              }
                              onClick={() => categoryProductsMutation.mutate(category.id)}
                            >
                              {isAdding ? (
                                <LoaderCircle className="size-4 animate-spin" />
                              ) : (
                                t("form.addCategory")
                              )}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-sm">{t("form.noCategories")}</p>
                  )}
                </div>
              </div>

              <form.Field name="productIds">
                {(field) =>
                  field.state.meta.errors[0] ? (
                    <p className="text-destructive text-sm">{field.state.meta.errors[0].message}</p>
                  ) : null
                }
              </form.Field>
            </CardContent>
          </Card>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              render={<Link href="/dashboard/inventory-audits" />}
            >
              {t("form.cancel")}
            </Button>
            <form.SubscribeButton disabled={createMutation.isPending}>
              {createMutation.isPending ? t("form.submitting") : t("form.submit")}
            </form.SubscribeButton>
          </div>
        </form.Form>
      </form.AppForm>
    </div>
  );
};
