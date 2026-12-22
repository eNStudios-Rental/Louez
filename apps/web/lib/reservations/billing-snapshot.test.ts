import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildReservationBillingSnapshot,
  resolveCustomerCompanyIdentity,
} from "./billing-snapshot";

const businessCheckout = {
  email: "client@example.test",
  firstName: "C",
  lastName: "T",
  customerType: "business" as const,
  companyName: " LUMY ",
  vatNumber: "123-456-32-18",
};

test("a business checkout freezes the normalized NIP on the reservation", () => {
  const identity = resolveCustomerCompanyIdentity(businessCheckout);
  assert.ok(identity);
  assert.deepEqual(buildReservationBillingSnapshot(businessCheckout, identity), {
    customerType: "business",
    companyName: "LUMY",
    companyNumber: null,
    companyNumberScheme: null,
    vatNumber: "1234563218",
  });
});

test("a business checkout with an invalid NIP is rejected", () => {
  assert.equal(
    resolveCustomerCompanyIdentity({ ...businessCheckout, vatNumber: "1234563219" }),
    null,
  );
});

test("an individual checkout carries no company, whatever the form still holds", () => {
  const checkout = { ...businessCheckout, customerType: "individual" as const };
  const identity = resolveCustomerCompanyIdentity(checkout);
  assert.ok(identity);
  assert.deepEqual(buildReservationBillingSnapshot(checkout, identity), {
    customerType: "individual",
    companyName: null,
    companyNumber: null,
    companyNumberScheme: null,
    vatNumber: null,
  });
});

test("a checkout without a type is billed as an individual", () => {
  const { customerType: _type, ...checkout } = businessCheckout;
  const identity = resolveCustomerCompanyIdentity(checkout);
  assert.ok(identity);
  assert.equal(buildReservationBillingSnapshot(checkout, identity).customerType, "individual");
});

test("a checkout freezes the store tax configuration on the reservation", () => {
  const identity = resolveCustomerCompanyIdentity(businessCheckout);
  assert.ok(identity);
  const taxSettings = {
    enabled: true,
    displayMode: "inclusive" as const,
    defaultRate: 20,
    taxLabel: "TVA",
    taxNumber: "FR00123456789",
  };

  assert.deepEqual(buildReservationBillingSnapshot(businessCheckout, identity, taxSettings), {
    customerType: "business",
    companyName: "LUMY",
    companyNumber: null,
    companyNumberScheme: null,
    vatNumber: "1234563218",
    tax: {
      enabled: true,
      displayMode: "inclusive",
      defaultRate: 20,
      taxLabel: "TVA",
    },
  });
});

test("an individual checkout with tax settings carries no company but keeps the tax snapshot", () => {
  const checkout = { ...businessCheckout, customerType: "individual" as const };
  const identity = resolveCustomerCompanyIdentity(checkout);
  assert.ok(identity);

  assert.deepEqual(
    buildReservationBillingSnapshot(checkout, identity, {
      enabled: false,
      displayMode: "exclusive",
      defaultRate: 10,
    }),
    {
      customerType: "individual",
      companyName: null,
      companyNumber: null,
      companyNumberScheme: null,
      vatNumber: null,
      tax: { enabled: false, displayMode: "exclusive", defaultRate: 10 },
    },
  );
});
