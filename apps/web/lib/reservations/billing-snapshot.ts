import type {
  ReservationBillingSnapshot,
  ReservationTaxSnapshot,
  TaxSettings,
} from "@louez/types";
import { INDIVIDUAL_BILLING } from "@louez/utils";
import {
  isValidPolishNip,
  normalizePolishNip,
  type CreateReservationCustomerInput,
} from "@louez/validations";

export interface CustomerCompanyIdentity {
  companyNumber: string | null;
  companyNumberScheme: "fr_siren" | "be_bce" | null;
  vatNumber: string | null;
}

/**
 * Normalize and validate the business identity before persisting invoice data.
 * The sole company identifier is the Polish NIP, stored as `vatNumber`; the
 * legacy `companyNumber` fields are always cleared. Null means the business
 * identity is invalid (missing company name or checksum-invalid NIP).
 */
export const resolveCustomerCompanyIdentity = (
  customer: CreateReservationCustomerInput,
): CustomerCompanyIdentity | null => {
  const empty: CustomerCompanyIdentity = {
    companyNumber: null,
    companyNumberScheme: null,
    vatNumber: null,
  };

  if (customer.customerType !== "business") return empty;
  if (!customer.companyName?.trim()) return null;

  const vatNumber = normalizePolishNip(customer.vatNumber ?? "");
  if (vatNumber.length > 0 && !isValidPolishNip(vatNumber)) return null;

  return {
    companyNumber: null,
    companyNumberScheme: null,
    vatNumber: vatNumber || null,
  };
};

const toReservationTaxSnapshot = (
  taxSettings: TaxSettings | null | undefined,
): ReservationTaxSnapshot | undefined =>
  taxSettings
    ? {
        enabled: taxSettings.enabled,
        displayMode: taxSettings.displayMode,
        defaultRate: taxSettings.defaultRate,
        ...(taxSettings.taxLabel !== undefined ? { taxLabel: taxSettings.taxLabel } : {}),
      }
    : undefined;

/**
 * Attach the store tax configuration to an existing billing identity so the
 * invoice keeps the tax rules that applied when the reservation was booked.
 */
export const attachReservationTaxSnapshot = (
  billing: ReservationBillingSnapshot,
  taxSettings: TaxSettings | null | undefined,
): ReservationBillingSnapshot => {
  const tax = toReservationTaxSnapshot(taxSettings);
  return tax ? { ...billing, tax } : billing;
};

/**
 * Billing identity frozen on the reservation: what the checkout said, with
 * the identifiers as normalized above. An individual checkout carries no
 * company at all, whatever the profile holds.
 */
export const buildReservationBillingSnapshot = (
  customer: Pick<CreateReservationCustomerInput, "customerType" | "companyName">,
  companyIdentity: CustomerCompanyIdentity,
  taxSettings?: TaxSettings | null,
): ReservationBillingSnapshot => {
  const billing: ReservationBillingSnapshot =
    customer.customerType === "business"
      ? {
          customerType: "business",
          companyName: customer.companyName?.trim() || null,
          companyNumber: companyIdentity.companyNumber,
          companyNumberScheme: companyIdentity.companyNumberScheme,
          vatNumber: companyIdentity.vatNumber,
        }
      : INDIVIDUAL_BILLING;
  return attachReservationTaxSnapshot(billing, taxSettings);
};
