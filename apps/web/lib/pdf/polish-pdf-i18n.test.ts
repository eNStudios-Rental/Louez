import assert from "node:assert/strict";
import { test } from "node:test";

import { getContractTranslations } from "./contract-i18n";
import { getInspectionTranslations } from "./inspection-i18n";
import { getInvoicePdfTranslations } from "./invoice-i18n";

test("Polish contract PDF translations are resolved", () => {
  const translations = getContractTranslations("pl");

  assert.equal(translations.documentType, "Umowa najmu");
  assert.equal(translations.sections.rentalPeriod, "Okres najmu");
});

test("Polish inspection PDF translations are resolved", () => {
  const translations = getInspectionTranslations("pl");

  assert.equal(translations.documentType.departure, "Protokół przekazania");
  assert.equal(translations.documentType.return, "Protokół zwrotu");
  assert.equal(translations.sections.signature, "Podpis");
});

test("Polish invoice PDF translations are resolved", () => {
  const translations = getInvoicePdfTranslations("pl");

  assert.equal(translations.documentType.invoice, "Faktura");
  assert.equal(translations.documentType.creditNote, "Nota korygująca");
  assert.equal(translations.labels.paymentMethod, "Metoda płatności");
  assert.equal(translations.legal?.latePayment, "Odsetki za opóźnienie naliczane są według obowiązującej stawki ustawowej.");
});
