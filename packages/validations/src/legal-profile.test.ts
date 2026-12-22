import assert from "node:assert/strict";
import { test } from "node:test";

import { storeLegalProfileSchema } from "./legal-profile";

const profile = {
  legalName: "Firma Sp. z o.o.",
  legalForm: "Sp. z o.o.",
  nipNumber: "123-456-32-18",
  siret: "",
  rcsCity: "",
  shareCapital: "",
  registeredAddress: "ul. Przykładowa 1",
  registeredAddressComplement: "",
  registeredPostalCode: "00-001",
  registeredCity: "Warszawa",
  country: "PL",
  invoicingEnabled: false,
  vatRegime: null,
  hasVatOnDebits: false,
};

test("a Polish legal profile accepts a valid NIP", () => {
  assert.equal(storeLegalProfileSchema.safeParse(profile).success, true);
});

test("a Polish legal profile rejects a NIP with an invalid checksum", () => {
  const result = storeLegalProfileSchema.safeParse({ ...profile, nipNumber: "1234563219" });
  assert.equal(result.success, false);
  if (!result.success) {
    assert.equal(result.error.issues[0]?.path[0], "nipNumber");
    assert.equal(result.error.issues[0]?.message, "validation.invalidNip");
  }
});
