"use server";

import { revalidatePath } from "next/cache";

import { and, eq } from "drizzle-orm";

import {
  db,
  integrationCredentials,
  storeIntegrations,
  storeLegalProfiles,
  storeSuperPdpIntegrations,
} from "@louez/db";
import {
  normalizePolishNip,
  normalizeShareCapital,
  storeLegalProfileSchema,
  type StoreLegalProfileInput,
} from "@louez/validations";

import { syncSuperPdpVatRegime } from "@/lib/integrations/providers/superpdp/company";
import { SUPERPDP_PROVIDER_KEY } from "@/lib/integrations/providers/superpdp/superpdp-client";
import { getCurrentStore, hasPermission } from "@/lib/store-context";

export type StoreLegalProfileRecord = typeof storeLegalProfiles.$inferSelect;

export type StoreLegalProfileQueryResult =
  | { status: "success"; profile: StoreLegalProfileRecord | null }
  | { status: "error"; error: string };

export type StoreLegalProfileActionResult =
  | { status: "success" }
  | { status: "error"; error: string };

/** Read the legal profile of the active store. */
export async function getStoreLegalProfile(): Promise<StoreLegalProfileQueryResult> {
  const store = await getCurrentStore();
  if (!store) {
    return { status: "error", error: "errors.unauthorized" };
  }

  const profile = await db.query.storeLegalProfiles.findFirst({
    where: eq(storeLegalProfiles.storeId, store.id),
  });

  return { status: "success", profile: profile ?? null };
}

/** Create or update the legal profile of the active store. */
export async function upsertStoreLegalProfile(
  data: StoreLegalProfileInput,
): Promise<StoreLegalProfileActionResult> {
  const store = await getCurrentStore();
  if (!store) {
    return { status: "error", error: "errors.unauthorized" };
  }

  if (!hasPermission(store.role, "manage_settings")) {
    return { status: "error", error: "errors.permissionDenied" };
  }

  const validated = storeLegalProfileSchema.safeParse(data);
  if (!validated.success) {
    return { status: "error", error: "errors.invalidData" };
  }

  const input = validated.data;
  const emptyToNull = (value: string) => (value.length > 0 ? value : null);

  const values = {
    legalName: input.legalName,
    legalForm: input.legalForm,
    // The NIP is the single company/tax identifier for a Polish business.
    companyNumber: normalizePolishNip(input.nipNumber),
    companyNumberScheme: null,
    siret: emptyToNull(input.siret),
    vatNumber: null,
    rcsCity: emptyToNull(input.rcsCity),
    shareCapital: normalizeShareCapital(input.shareCapital),
    registeredAddress: input.registeredAddress,
    registeredAddressComplement: emptyToNull(input.registeredAddressComplement),
    registeredPostalCode: input.registeredPostalCode,
    registeredCity: input.registeredCity,
    country: input.country,
    invoicingEnabled: input.invoicingEnabled,
    vatRegime: input.vatRegime,
    hasVatOnDebits: input.hasVatOnDebits,
    updatedAt: new Date(),
  };

  await db
    .insert(storeLegalProfiles)
    .values({ storeId: store.id, ...values })
    .onDuplicateKeyUpdate({ set: values });

  // The PDP's e-reporting calendar follows the VAT regime; keep it in sync
  // for connected stores (best-effort, never blocks the save).
  void syncSuperPdpVatRegime(store.id);

  revalidatePath("/dashboard/settings/invoicing");
  return { status: "success" };
}

/**
 * Development-only escape hatch: wipe the legal profile and the Super PDP
 * enrollment of the active store so the setup wizard can be replayed.
 */
export async function resetInvoicingSetupForDev(): Promise<StoreLegalProfileActionResult> {
  if (process.env.NODE_ENV === "production") {
    return { status: "error", error: "errors.unauthorized" };
  }

  const store = await getCurrentStore();
  if (!store) {
    return { status: "error", error: "errors.unauthorized" };
  }

  if (!hasPermission(store.role, "manage_settings")) {
    return { status: "error", error: "errors.permissionDenied" };
  }

  const integration = await db.query.storeIntegrations.findFirst({
    where: and(
      eq(storeIntegrations.storeId, store.id),
      eq(storeIntegrations.providerKey, SUPERPDP_PROVIDER_KEY),
    ),
    columns: { id: true },
  });

  if (integration) {
    await db
      .delete(integrationCredentials)
      .where(eq(integrationCredentials.integrationId, integration.id));
    await db
      .delete(storeSuperPdpIntegrations)
      .where(eq(storeSuperPdpIntegrations.integrationId, integration.id));
    await db.delete(storeIntegrations).where(eq(storeIntegrations.id, integration.id));
  }

  await db.delete(storeLegalProfiles).where(eq(storeLegalProfiles.storeId, store.id));

  revalidatePath("/dashboard/settings/invoicing");
  return { status: "success" };
}


