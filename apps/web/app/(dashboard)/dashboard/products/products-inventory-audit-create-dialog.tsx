"use client";

import { useState } from "react";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, LoaderCircle, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { z } from "zod";

import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  toastManager,
} from "@louez/ui";
import { cn } from "@louez/utils";

import { RootError } from "@/components/form/root-error";
import { useDebounce } from "@/hooks/use-debounce";
import { useAppForm } from "@/hooks/form/form";
import { categoriesQueries } from "@/lib/queries/categories.queries";
import { inventoryAuditsQueries } from "@/lib/queries/inventory-audits.queries";
import { orpc } from "@/lib/orpc/react";

interface InventoryAuditAssignee {
  id: string;
  name: string | null;
  email: string;
}

interface InventoryAuditFormValues {
  title: string;
  scheduledDate: string;
  assigneeIds: string[];
  productIds: string[];
  categoryIds: string[];
}

interface InventoryAuditCreateDialogProps {
  members: InventoryAuditAssignee[];
  onOpenChange: (open: boolean) => void;
}

function getLocalDateInputValue() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const InventoryAuditCreateDialog = ({
  members,
  onOpenChange,
}: InventoryAuditCreateDialogProps) => {
  const t = useTranslations("dashboard.products.inventoryReports");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const [productSearch, setProductSearch] = useState("");
  const [selectedProducts, setSelectedProducts] = useState<Array<{ id: string; name: string }>>([]);
  const debouncedProductSearch = useDebounce(productSearch.trim(), 250);
  const categoriesQuery = useQuery(categoriesQueries.list());
  const productsQuery = useQuery({
    ...inventoryAuditsQueries.searchProducts(debouncedProductSearch),
    enabled: debouncedProductSearch.length > 0,
  });

  const createMutation = useMutation({
    ...inventoryAuditsQueries.create(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.dashboard.inventoryAudits.list.key(),
      });
      toastManager.add({ title: t("created"), type: "success" });
      onOpenChange(false);
    },
    onError: () => {
      toastManager.add({ title: tErrors("generic"), type: "error" });
    },
  });

  const defaultValues: InventoryAuditFormValues = {
    title: "",
    scheduledDate: getLocalDateInputValue(),
    assigneeIds: [],
    productIds: [],
    categoryIds: [],
  };

  const formSchema = z
    .object({
      title: z.string().max(255),
      scheduledDate: z.string().min(1, t("dateRequired")),
      assigneeIds: z.array(z.string()).min(1, t("assigneesRequired")),
      productIds: z.array(z.string()),
      categoryIds: z.array(z.string()),
    })
    .refine((value) => value.productIds.length > 0 || value.categoryIds.length > 0, {
      message: t("scopeRequired"),
      path: ["productIds"],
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
    onSubmit: async ({ value }) => {
      await createMutation.mutateAsync(value);
    },
  });

  const mutationError = createMutation.error;
  const submitError = mutationError
    ? mutationError.message.startsWith("errors.")
      ? tErrors(mutationError.message.replace(/^errors\./, ""))
      : tErrors("generic")
    : null;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogPopup className="sm:max-w-2xl">
        <form.AppForm>
          <form.Form className="flex min-h-0 flex-col" formName="inventory-audit-create">
            <DialogHeader>
              <DialogTitle>{t("form.title")}</DialogTitle>
              <DialogDescription>{t("form.description")}</DialogDescription>
            </DialogHeader>

            <DialogPanel className="space-y-5">
              <RootError error={submitError} />

              <form.AppField name="title">
                {(field) => (
                  <field.Input label={t("form.name")} placeholder={t("form.namePlaceholder")} />
                )}
              </form.AppField>

              <form.Field name="scheduledDate">
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor={field.name}>{t("form.date")} *</Label>
                    <Input
                      id={field.name}
                      type="date"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                      aria-invalid={field.state.meta.errors.length > 0}
                    />
                    {field.state.meta.errors[0] && (
                      <p className="text-destructive text-sm">
                        {field.state.meta.errors[0].message}
                      </p>
                    )}
                  </div>
                )}
              </form.Field>

              <form.Field name="assigneeIds">
                {(field) => (
                  <div className="space-y-2">
                    <Label>{t("form.assignees")} *</Label>
                    {members.length === 0 ? (
                      <p className="text-muted-foreground text-sm">{t("form.noMembers")}</p>
                    ) : (
                      <div className="grid max-h-40 gap-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
                        {members.map((member) => (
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
                    )}
                    {field.state.meta.errors[0] && (
                      <p className="text-destructive text-sm">
                        {field.state.meta.errors[0].message}
                      </p>
                    )}
                  </div>
                )}
              </form.Field>

              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="inventory-product-search">{t("form.products")}</Label>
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

                  {selectedProducts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedProducts.map((product) => (
                        <Badge key={product.id} variant="outline" className="gap-1">
                          {product.name}
                          <button
                            type="button"
                            aria-label={t("form.removeProduct", { name: product.name })}
                            onClick={() => {
                              setSelectedProducts((current) =>
                                current.filter((item) => item.id !== product.id),
                              );
                              form.setFieldValue("productIds", (current) =>
                                current.filter((id) => id !== product.id),
                              );
                            }}
                            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <X className="size-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}

                  {productSearch.trim().length > 0 && (
                    <div className="max-h-40 overflow-y-auto rounded-lg border p-2">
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
                                        field.handleChange(
                                          field.state.value.filter((id) => id !== product.id),
                                        );
                                        setSelectedProducts((current) =>
                                          current.filter((item) => item.id !== product.id),
                                        );
                                      } else {
                                        field.handleChange([...field.state.value, product.id]);
                                        setSelectedProducts((current) => [...current, product]);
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
                  )}
                </div>

                <form.Field name="categoryIds">
                  {(field) => (
                    <div className="space-y-2">
                      <Label>{t("form.categories")}</Label>
                      {categoriesQuery.isPending ? (
                        <div className="space-y-2">
                          <Skeleton className="h-9" />
                          <Skeleton className="h-9" />
                        </div>
                      ) : categoriesQuery.isError ? (
                        <p role="alert" className="text-destructive text-sm">
                          {t("form.categoriesError")}
                        </p>
                      ) : categoriesQuery.data?.length ? (
                        <div className="grid max-h-40 gap-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
                          {categoriesQuery.data.map((category) => (
                            <label
                              key={category.id}
                              className="flex cursor-pointer items-center gap-2 text-sm"
                            >
                              <Checkbox
                                checked={field.state.value.includes(category.id)}
                                onCheckedChange={(checked) => {
                                  field.handleChange(
                                    checked
                                      ? [...field.state.value, category.id]
                                      : field.state.value.filter((id) => id !== category.id),
                                  );
                                }}
                              />
                              <span className="min-w-0 truncate">{category.name}</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <p className="text-muted-foreground text-sm">{t("form.noCategories")}</p>
                      )}
                    </div>
                  )}
                </form.Field>

                <form.Field name="productIds">
                  {(field) =>
                    field.state.meta.errors[0] ? (
                      <p className="text-destructive text-sm">
                        {field.state.meta.errors[0].message}
                      </p>
                    ) : null
                  }
                </form.Field>
              </div>
            </DialogPanel>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("form.cancel")}
              </Button>
              <form.SubscribeButton disabled={createMutation.isPending}>
                {t("form.submit")}
              </form.SubscribeButton>
            </DialogFooter>
          </form.Form>
        </form.AppForm>
      </DialogPopup>
    </Dialog>
  );
};
