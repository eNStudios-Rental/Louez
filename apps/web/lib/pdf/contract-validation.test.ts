import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isValidElement, type ReactNode } from "react";
import * as nodeModule from "node:module";
import fr from "@/messages/fr.json";

const fixtureDirectory = mkdtempSync(join(tmpdir(), "louez-contract-test-"));
const fixturePath = join(fixtureDirectory, "env.cjs");
writeFileSync(fixturePath, "exports.env = { NEXT_PUBLIC_APP_URL: 'https://example.invalid' };");
after(() => rmSync(fixtureDirectory, { recursive: true }));
const registerHooks = Reflect.get(nodeModule, "registerHooks");
if (typeof registerHooks !== "function")
  throw new Error("This test requires Node.js registerHooks");
registerHooks({
  resolve(
    specifier: string,
    context: { parentURL?: string },
    nextResolve: (
      specifier: string,
      context: { parentURL?: string },
    ) => { url: string; shortCircuit?: boolean },
  ) {
    if (specifier === "@/env" || specifier.endsWith("/apps/web/env.ts"))
      return { shortCircuit: true, url: pathToFileURL(fixturePath).href };
    return specifier === "server-only"
      ? { shortCircuit: true, url: "node:module" }
      : nextResolve(specifier, context);
  },
});

const textOf = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(" ");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
};

const renderText = async (
  automatic: boolean,
  signedAtBooking = false,
  endDate: Date | null = new Date("2026-09-11T09:00:00Z"),
) => {
  const { ContractDocument } = await import("./contract");
  return textOf(
    ContractDocument({
      store: {
        slug: "test",
        name: "Test location",
        address: null,
        phone: null,
        email: null,
        logoUrl: null,
        siret: null,
        tvaNumber: null,
      },
      reservation: {
        number: "TEST",
        startDate: new Date("2026-09-10T09:00:00Z"),
        endDate,
        createdAt: new Date("2026-09-08T09:00:00Z"),
        signedAt: new Date("2026-09-08T09:00:00Z"),
        automaticContractValidation: automatic,
        signedAtBooking,
        subtotalAmount: "20",
        totalAmount: "20",
        depositAmount: "0",
        customer: {
          firstName: "Test",
          lastName: "Client",
          email: "test@example.invalid",
          phone: null,
          address: null,
        },
        items: [],
        payments: [],
      },
      document: { number: "TEST", generatedAt: new Date("2026-09-08T09:00:00Z") },
      translations: fr.contract,
      locale: "fr",
      timezone: "Europe/Paris",
    }),
  );
};

test("automatic validation uses factual wording instead of a customer signature declaration", async () => {
  const text = await renderText(true);
  assert.ok(text.includes(fr.contract.signature.automatic));
  assert.ok(text.includes(fr.contract.signature.automaticText));
  assert.ok(!text.includes(fr.contract.signature.customerText));
});

test("a storefront booking reads as signed at booking, with its booking and validation dates", async () => {
  const text = await renderText(true, true);
  assert.ok(text.includes(fr.contract.signature.atBooking));
  assert.ok(text.includes(fr.contract.signature.atBookingText));
  assert.ok(text.includes(fr.contract.signature.signedOnLabel));
  assert.ok(text.includes(fr.contract.signature.validatedOnLabel));
  assert.ok(!text.includes(fr.contract.signature.automaticText));
  assert.ok(!text.includes(fr.contract.signature.customerText));
});

test("a drawn customer signature outranks the booking acceptance", async () => {
  const text = await renderText(false, true);
  assert.ok(text.includes(fr.contract.signature.customerText));
  assert.ok(!text.includes(fr.contract.signature.atBookingText));
});

test("existing customer signatures retain their original wording", async () => {
  const text = await renderText(false);
  assert.ok(text.includes(fr.contract.signature.customerText));
  assert.ok(!text.includes(fr.contract.signature.automaticText));
});

test("open-ended reservations show the no end date label instead of the start date", async () => {
  const text = await renderText(false, false, null);
  assert.ok(text.includes(fr.contract.period.noEndDate));
});

test("VAT contracts show the summary discount and a distinct pre-discount gross total", async () => {
  const { ContractDocument } = await import("./contract");
  const text = textOf(
    ContractDocument({
      store: {
        slug: "test",
        name: "Test location",
        address: null,
        phone: null,
        email: null,
        logoUrl: null,
        siret: null,
        tvaNumber: null,
        settings: { tax: { displayMode: "inclusive" } },
      },
      reservation: {
        number: "TEST",
        startDate: new Date("2026-09-10T09:00:00Z"),
        endDate: new Date("2026-09-11T09:00:00Z"),
        createdAt: new Date("2026-09-08T09:00:00Z"),
        signedAt: new Date("2026-09-08T09:00:00Z"),
        automaticContractValidation: false,
        signedAtBooking: false,
        subtotalAmount: "123.00",
        totalAmount: "110.70",
        depositAmount: "0",
        deliveryFee: "0.00",
        discountAmount: "12.30",
        subtotalExclTax: "90.00",
        taxAmount: "20.70",
        taxRate: "23.00",
        customer: {
          firstName: "Test",
          lastName: "Client",
          email: "test@example.invalid",
          phone: null,
          address: null,
        },
        items: [
          {
            productSnapshot: { name: "Paddle" },
            quantity: 1,
            unitPrice: "123.00",
            totalPrice: "123.00",
            taxRate: "23.00",
          },
        ],
        payments: [],
      },
      document: { number: "TEST", generatedAt: new Date("2026-09-08T09:00:00Z") },
      translations: fr.contract,
      locale: "fr",
      currency: "EUR",
      timezone: "Europe/Paris",
    }),
  );

  assert.ok(text.includes(fr.contract.totals.discount));
  assert.ok(text.includes("123,00"));
  assert.ok(text.includes("12,30"));
  assert.ok(text.includes("110,70"));
});
