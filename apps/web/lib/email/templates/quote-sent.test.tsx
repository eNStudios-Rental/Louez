import assert from "node:assert/strict";
import { test } from "node:test";
import { render } from "@react-email/render";

import { QuoteSentEmail } from "./quote-sent";

test("shows final item prices and only the reservation-level discount in Polish", async () => {
  const html = await render(
    QuoteSentEmail({
      storeName: "Sklep",
      customerFirstName: "Jan",
      reservationNumber: "TEST-001",
      startDate: new Date("2026-09-08T09:00:00Z"),
      endDate: new Date("2026-09-09T09:00:00Z"),
      items: [{ name: "Kask", quantity: 1, totalPrice: 90 }],
      subtotal: 90,
      discountAmount: 5,
      total: 85,
      reservationUrl: "https://example.com/quote",
      locale: "pl",
      currency: "EUR",
    }),
  );

  assert.match(html, /Otrzymałeś wycenę/);
  assert.match(html, /Suma częściowa/);
  assert.match(html, /Rabat/);
  assert.match(html, /90,00/);
  assert.match(html, /5,00/);
  assert.match(html, /85,00/);
  assert.doesNotMatch(html, /100,00/);
});
