import type { InvoiceCompanyNumberScheme } from "./invoice";

/**
 * Store tax configuration frozen at booking time. Invoices use this instead
 * of the store's current settings so later changes never rewrite historical
 * tax on an existing reservation.
 */
export interface ReservationTaxSnapshot {
  enabled: boolean;
  displayMode: "inclusive" | "exclusive";
  defaultRate: number;
  taxLabel?: string;
}

/**
 * Billing identity a reservation was booked under, frozen at booking time.
 * Invoices, contracts, and insurance read this rather than the customer's
 * profile, so a later checkout as an individual or a profile edit never
 * rewrites who an existing reservation is billed to.
 */
export interface ReservationBillingSnapshot {
  customerType: "individual" | "business";
  companyName: string | null;
  companyNumber: string | null;
  companyNumberScheme: InvoiceCompanyNumberScheme | null;
  vatNumber: string | null;
  /** Absent on reservations booked before tax snapshots were persisted. */
  tax?: ReservationTaxSnapshot;
}
