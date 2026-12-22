import type { PricingMode } from "@/lib/utils/duration";
import type { CartLineIntent, CartPeriod } from "@/lib/utils/util.cart-lines";
import {
  buildSelectionSignature,
  createCartLineId,
  detachOrphanRequiredLines,
} from "@/lib/utils/util.cart-lines";

/** Key every store used before carts were scoped per store. */
export const LEGACY_CART_STORAGE_KEY = "louez_cart";

/** `louez_cart:{slug}`: one cart per store, so two shops never share a basket. */
export const getCartStorageKey = (storeSlug: string): string =>
  `${LEGACY_CART_STORAGE_KEY}:${storeSlug}`;

const PRICING_MODES = new Set<PricingMode>(["hour", "day", "week"]);
const PRICING_KINDS = new Set(["duration", "fixed"] as const);
const STOCK_KINDS = new Set(["returnable", "consumable", "untracked"] as const);

type StoredPricingKind = "duration" | "fixed";
type StoredStockKind = "returnable" | "consumable" | "untracked";
type StoredTaxSettings = { inheritFromStore: boolean; customRate?: number } | null;

export interface StoredCartLine {
  lineId?: string;
  selectionSignature?: string;
  productId: string;
  productSlug?: string | null;
  productName?: string;
  productImage?: string | null;
  taxSettings?: StoredTaxSettings;
  quantity: number;
  maxQuantity?: number | null;
  pricingKind?: StoredPricingKind;
  stockKind?: StoredStockKind;
  selectedAttributes?: Record<string, string>;
  parentLineId?: string;
  requiredQuantity?: number;
}

interface StoredCartPeriod {
  startDate: string;
  endDate: string;
}

interface ParsedStoredCart {
  storeSlug: string | null;
  lines: StoredCartLine[];
  period: CartPeriod | null;
  pricingMode: PricingMode;
  globalStartDate?: string | null;
  globalEndDate?: string | null;
}

export interface StoredCart {
  storeSlug: string | null;
  lines: StoredCartLine[];
  period: CartPeriod | null;
  pricingMode: PricingMode;
}

/** The subset of `Storage` the codec touches; tests pass a plain map. */
export interface CartStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readOptionalString = (value: unknown): string | undefined | "invalid" => {
  if (value === undefined) return undefined;
  return typeof value === "string" ? value : "invalid";
};

const readOptionalNullableString = (
  value: unknown,
): string | null | undefined | "invalid" => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "string" ? value : "invalid";
};

const readNonEmptyString = (value: unknown): string | undefined | "invalid" => {
  if (value === undefined) return undefined;
  return typeof value === "string" && value.length > 0 ? value : "invalid";
};

const readIntegerAtLeastOne = (value: unknown): number | undefined | "invalid" => {
  if (value === undefined) return undefined;
  return typeof value === "number" && Number.isInteger(value) && value >= 1 ? value : "invalid";
};

const readOptionalNumber = (value: unknown): number | undefined | null | "invalid" => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "number" ? value : "invalid";
};

const parseStoredTaxSettings = (value: unknown): StoredTaxSettings | undefined | "invalid" => {
  if (value === undefined || value === null) return value;
  if (!isRecord(value) || typeof value.inheritFromStore !== "boolean") return "invalid";
  if (value.customRate !== undefined && typeof value.customRate !== "number") return "invalid";
  return {
    inheritFromStore: value.inheritFromStore,
    ...(value.customRate !== undefined ? { customRate: value.customRate } : {}),
  };
};

const parseSelectedAttributes = (
  value: unknown,
): Record<string, string> | undefined | "invalid" => {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return "invalid";
  const attributes: Record<string, string> = {};
  for (const [key, attribute] of Object.entries(value)) {
    if (typeof attribute !== "string") return "invalid";
    attributes[key] = attribute;
  }
  return attributes;
};

const parseStoredCartLine = (value: unknown): StoredCartLine | null => {
  if (!isRecord(value)) return null;

  const productId = readNonEmptyString(value.productId);
  const quantity = readIntegerAtLeastOne(value.quantity);
  if (typeof productId !== "string" || typeof quantity !== "number") return null;

  const lineId = readNonEmptyString(value.lineId);
  const selectionSignature = readNonEmptyString(value.selectionSignature);
  const productSlug = readOptionalNullableString(value.productSlug);
  const productName = readOptionalString(value.productName);
  const productImage = readOptionalNullableString(value.productImage);
  const taxSettings = parseStoredTaxSettings(value.taxSettings);
  const maxQuantity = readOptionalNumber(value.maxQuantity);
  const pricingKind = value.pricingKind;
  const stockKind = value.stockKind;
  const selectedAttributes = parseSelectedAttributes(value.selectedAttributes);
  const parentLineId = readNonEmptyString(value.parentLineId);
  const requiredQuantity = readIntegerAtLeastOne(value.requiredQuantity);

  if (
    lineId === "invalid" ||
    selectionSignature === "invalid" ||
    productSlug === "invalid" ||
    productName === "invalid" ||
    productImage === "invalid" ||
    taxSettings === "invalid" ||
    maxQuantity === "invalid" ||
    selectedAttributes === "invalid" ||
    parentLineId === "invalid" ||
    requiredQuantity === "invalid" ||
    (pricingKind !== undefined && !PRICING_KINDS.has(pricingKind as StoredPricingKind)) ||
    (stockKind !== undefined && !STOCK_KINDS.has(stockKind as StoredStockKind))
  ) {
    return null;
  }

  return {
    productId,
    quantity,
    ...(lineId !== undefined ? { lineId } : {}),
    ...(selectionSignature !== undefined ? { selectionSignature } : {}),
    ...(productSlug !== undefined ? { productSlug } : {}),
    ...(productName !== undefined ? { productName } : {}),
    ...(productImage !== undefined ? { productImage } : {}),
    ...(taxSettings !== undefined ? { taxSettings } : {}),
    ...(maxQuantity !== undefined ? { maxQuantity } : {}),
    ...(pricingKind !== undefined ? { pricingKind: pricingKind as StoredPricingKind } : {}),
    ...(stockKind !== undefined ? { stockKind: stockKind as StoredStockKind } : {}),
    ...(selectedAttributes !== undefined ? { selectedAttributes } : {}),
    ...(parentLineId !== undefined ? { parentLineId } : {}),
    ...(requiredQuantity !== undefined ? { requiredQuantity } : {}),
  };
};

const parseStoredCartLines = (value: unknown): StoredCartLine[] | undefined | "invalid" => {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return "invalid";
  const lines: StoredCartLine[] = [];
  for (const entry of value) {
    const line = parseStoredCartLine(entry);
    if (!line) return "invalid";
    lines.push(line);
  }
  return lines;
};

const parseStoredCartPeriod = (value: unknown): StoredCartPeriod | null | undefined | "invalid" => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!isRecord(value) || typeof value.startDate !== "string" || typeof value.endDate !== "string") {
    return "invalid";
  }
  return { startDate: value.startDate, endDate: value.endDate };
};

const parseStoredPeriod = (parsed: {
  period: CartPeriod | null;
  globalStartDate?: string | null;
  globalEndDate?: string | null;
}): CartPeriod | null => {
  if (parsed.period) {
    return parsed.period;
  }
  if (parsed.globalStartDate && parsed.globalEndDate) {
    return { startDate: parsed.globalStartDate, endDate: parsed.globalEndDate };
  }
  return null;
};

/** Parses a raw storage value; anything malformed yields `null` (start fresh). */
export const parseStoredCart = (raw: string | null): StoredCart | null => {
  if (!raw) {
    return null;
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }

  const parsed = parseStoredCartObject(json);
  if (!parsed) return null;

  return {
    storeSlug: parsed.storeSlug,
    lines: parsed.lines,
    period: parseStoredPeriod(parsed),
    pricingMode: parsed.pricingMode,
  };
};

/** Validates the persisted cart shape without pulling zod into the storefront chunk. */
const parseStoredCartObject = (value: unknown): ParsedStoredCart | null => {
  if (!isRecord(value)) return null;

  const storeSlug = readOptionalNullableString(value.storeSlug);
  const lines = parseStoredCartLines(value.lines);
  const items = parseStoredCartLines(value.items);
  const period = parseStoredCartPeriod(value.period);
  const globalStartDate = readOptionalNullableString(value.globalStartDate);
  const globalEndDate = readOptionalNullableString(value.globalEndDate);
  const pricingMode = value.pricingMode;

  if (
    storeSlug === "invalid" ||
    lines === "invalid" ||
    items === "invalid" ||
    period === "invalid" ||
    globalStartDate === "invalid" ||
    globalEndDate === "invalid" ||
    (pricingMode !== undefined && !PRICING_MODES.has(pricingMode as PricingMode))
  ) {
    return null;
  }

  return {
    storeSlug: storeSlug ?? null,
    lines: lines ?? items ?? [],
    period: period ?? null,
    pricingMode: (pricingMode as PricingMode | undefined) ?? "day",
    ...(globalStartDate !== undefined ? { globalStartDate } : {}),
    ...(globalEndDate !== undefined ? { globalEndDate } : {}),
  };
};

/** Restores a stored line as an intent line the resolution will complete. */
export const toCartLineIntent = (line: StoredCartLine): CartLineIntent => ({
  lineId: line.lineId ?? createCartLineId(),
  selectionSignature: line.selectionSignature ?? buildSelectionSignature(line.selectedAttributes),
  productId: line.productId,
  productSlug: line.productSlug ?? null,
  productName: line.productName ?? "",
  productImage: line.productImage ?? null,
  ...(line.taxSettings !== undefined ? { taxSettings: line.taxSettings } : {}),
  price: 0,
  deposit: 0,
  quantity: line.quantity,
  maxQuantity:
    line.stockKind === "untracked" ? null : (line.maxQuantity ?? Math.max(1, line.quantity)),
  pricingKind: line.pricingKind ?? "duration",
  stockKind: line.stockKind,
  selectedAttributes: line.selectedAttributes,
  parentLineId: line.parentLineId,
  requiredQuantity: line.requiredQuantity,
});

export const toStoredCartLine = (line: CartLineIntent): StoredCartLine => ({
  lineId: line.lineId,
  selectionSignature: line.selectionSignature,
  productId: line.productId,
  productSlug: line.productSlug ?? null,
  productName: line.productName,
  productImage: line.productImage,
  ...(line.taxSettings !== undefined ? { taxSettings: line.taxSettings } : {}),
  quantity: line.quantity,
  maxQuantity: line.maxQuantity,
  pricingKind: line.pricingKind,
  stockKind: line.stockKind,
  selectedAttributes: line.selectedAttributes,
  parentLineId: line.parentLineId,
  requiredQuantity: line.requiredQuantity,
});

export interface RestoredCart {
  lines: CartLineIntent[];
  period: CartPeriod | null;
  pricingMode: PricingMode;
}

const EMPTY_RESTORED_CART: RestoredCart = {
  lines: [],
  period: null,
  pricingMode: "day",
};

/**
 * Reads the store's cart. The first visit after the key change migrates the
 * legacy `louez_cart` entry: it is kept only when it belonged to this store,
 * and removed either way so no other store inherits it.
 */
export const readCartFromStorage = (storage: CartStorageLike, storeSlug: string): RestoredCart => {
  const scopedKey = getCartStorageKey(storeSlug);
  let stored = parseStoredCart(storage.getItem(scopedKey));

  const legacyRaw = storage.getItem(LEGACY_CART_STORAGE_KEY);
  if (legacyRaw !== null) {
    storage.removeItem(LEGACY_CART_STORAGE_KEY);
    if (!stored) {
      const legacy = parseStoredCart(legacyRaw);
      if (legacy && legacy.storeSlug === storeSlug) {
        stored = legacy;
      }
    }
  }

  if (!stored) {
    return EMPTY_RESTORED_CART;
  }

  return {
    lines: detachOrphanRequiredLines(stored.lines.map(toCartLineIntent)),
    period: stored.period,
    pricingMode: stored.pricingMode,
  };
};

export const writeCartToStorage = (
  storage: CartStorageLike,
  storeSlug: string,
  cart: RestoredCart,
): void => {
  const stored: StoredCart = {
    storeSlug,
    lines: cart.lines.map(toStoredCartLine),
    period: cart.period,
    pricingMode: cart.pricingMode,
  };
  storage.setItem(getCartStorageKey(storeSlug), JSON.stringify(stored));
};
