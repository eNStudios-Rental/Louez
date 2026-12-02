import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { dashboardProcedure, requirePermission } from "../../procedures";
import {
  completeInventoryAudit,
  createInventoryAudit,
  deleteInventoryAudit,
  getInventoryAuditAllProducts,
  getInventoryAuditCategoryProducts,
  getInventoryAuditDetails,
  getInventoryAudits,
  getInventoryAuditMembers,
  searchInventoryAuditProducts,
  startInventoryAudit,
  updateInventoryAuditRecord,
} from "../../services/inventory-audits";

const auditStatusSchema = z.enum(["pending", "in_progress", "completed"]);
const auditConditionSchema = z.enum(["good", "worn", "damaged", "missing"]);

const auditMemberSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
});

const auditProductSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const auditProductSelectionSchema = auditProductSchema.extend({
  hasRecords: z.boolean(),
});

const auditSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  scheduledDate: z.string(),
  status: auditStatusSchema,
  startedAt: z.date().nullable(),
  completedAt: z.date().nullable(),
  createdAt: z.date(),
  assignees: z.array(auditMemberSchema),
  products: z.array(auditProductSchema),
  categories: z.array(auditProductSchema),
  scopeGroups: z.array(
    z.object({
      id: z.string().nullable(),
      name: z.string().nullable(),
      products: z.array(auditProductSchema),
    }),
  ),
});

const auditRecordSchema = z.object({
  id: z.string(),
  recordNumber: z.number().int(),
  referenceNumber: z.string().nullable(),
  serialNumber: z.string().nullable(),
  condition: auditConditionSchema.nullable(),
  notes: z.string().nullable(),
  photoUrls: z.array(z.string()),
  checkedAt: z.date().nullable(),
});

const auditDetailSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  scheduledDate: z.string(),
  status: auditStatusSchema,
  startedAt: z.date().nullable(),
  completedAt: z.date().nullable(),
  createdAt: z.date(),
  assignees: z.array(auditMemberSchema),
  categories: z.array(auditProductSchema),
  scopeGroups: z.array(
    z.object({
      id: z.string().nullable(),
      name: z.string().nullable(),
      products: z.array(auditProductSchema),
    }),
  ),
  products: z.array(
    z.object({
      id: z.string(),
      productId: z.string(),
      productName: z.string(),
      productImage: z.string().nullable(),
      stockKind: z.enum(["returnable", "consumable", "untracked"]),
      trackUnits: z.boolean(),
      records: z.array(auditRecordSchema),
    }),
  ),
});

const list = dashboardProcedure
  .output(
    z.object({
      audits: z.array(auditSchema),
    }),
  )
  .handler(({ context }) => getInventoryAudits(context.store.id));

const members = dashboardProcedure
  .output(z.array(auditMemberSchema))
  .handler(({ context }) => getInventoryAuditMembers(context.store.id));

const detail = dashboardProcedure
  .input(z.object({ auditId: z.string().min(1) }))
  .output(auditDetailSchema)
  .handler(({ context, input }) => getInventoryAuditDetails(context.store.id, input.auditId));

const searchProducts = dashboardProcedure
  .input(z.object({ query: z.string().trim().min(1).max(100) }))
  .output(z.array(auditProductSelectionSchema))
  .handler(({ context, input }) => searchInventoryAuditProducts(context.store.id, input.query));

const allProducts = dashboardProcedure
  .output(z.array(auditProductSelectionSchema))
  .handler(({ context }) => getInventoryAuditAllProducts(context.store.id));

const categoryProducts = dashboardProcedure
  .input(z.object({ categoryId: z.string().min(1) }))
  .output(z.array(auditProductSelectionSchema))
  .handler(({ context, input }) =>
    getInventoryAuditCategoryProducts(context.store.id, input.categoryId),
  );

const createInputSchema = z
  .object({
    title: z.string().trim().max(255).optional(),
    scheduledDate: z.iso.date(),
    assigneeIds: z.array(z.string().min(1)).min(1).max(100),
    productIds: z.array(z.string().min(1)).max(5000),
    categoryIds: z.array(z.string().min(1)).max(200),
  })
  .refine((input) => input.productIds.length > 0 || input.categoryIds.length > 0, {
    message: "errors.invalidData",
    path: ["productIds"],
  })
  .refine((input) => new Set(input.assigneeIds).size === input.assigneeIds.length, {
    message: "errors.invalidData",
    path: ["assigneeIds"],
  })
  .refine((input) => new Set(input.productIds).size === input.productIds.length, {
    message: "errors.invalidData",
    path: ["productIds"],
  })
  .refine((input) => new Set(input.categoryIds).size === input.categoryIds.length, {
    message: "errors.invalidData",
    path: ["categoryIds"],
  });

const create = requirePermission("write")
  .input(createInputSchema)
  .output(z.object({ id: z.string() }))
  .handler(({ context, input }) => {
    if (input.productIds.length === 0 && input.categoryIds.length === 0) {
      throw new ORPCError("BAD_REQUEST", { message: "errors.invalidData" });
    }

    return createInventoryAudit({
      ...input,
      storeId: context.store.id,
      userId: context.session.user.id,
    });
  });

const start = requirePermission("write")
  .input(z.object({ auditId: z.string().min(1) }))
  .output(z.object({ status: z.literal("in_progress") }))
  .handler(({ context, input }) =>
    startInventoryAudit({ storeId: context.store.id, auditId: input.auditId }),
  );

const updateRecordInputSchema = z
  .object({
    auditId: z.string().min(1),
    recordId: z.string().min(1),
    condition: auditConditionSchema.nullable().optional(),
    notes: z.string().max(5000).nullable().optional(),
    photoUrls: z.array(z.string().min(1)).max(5).nullable().optional(),
    checked: z.boolean().optional(),
  })
  .refine(
    (input) =>
      input.condition !== undefined ||
      input.notes !== undefined ||
      input.photoUrls !== undefined ||
      input.checked !== undefined,
    { message: "errors.invalidData" },
  );

const updateRecord = requirePermission("write")
  .input(updateRecordInputSchema)
  .output(z.object({ id: z.string() }))
  .handler(({ context, input }) =>
    updateInventoryAuditRecord({
      ...input,
      storeId: context.store.id,
    }),
  );

const complete = requirePermission("write")
  .input(z.object({ auditId: z.string().min(1) }))
  .output(z.object({ status: z.literal("completed") }))
  .handler(({ context, input }) =>
    completeInventoryAudit({ storeId: context.store.id, auditId: input.auditId }),
  );

const remove = dashboardProcedure
  .input(z.object({ auditId: z.string().min(1) }))
  .output(z.object({ id: z.string() }))
  .handler(({ context, input }) => {
    if (context.store.role !== "owner" && context.store.role !== "admin") {
      throw new ORPCError("FORBIDDEN", { message: "errors.permissionDenied" });
    }

    return deleteInventoryAudit(context.store.id, input.auditId);
  });

export const dashboardInventoryAuditsRouter = {
  list,
  members,
  detail,
  searchProducts,
  allProducts,
  categoryProducts,
  create,
  start,
  updateRecord,
  complete,
  remove,
};
