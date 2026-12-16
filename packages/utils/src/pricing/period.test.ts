import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveReservationPricingPeriod } from "./index";

const reservationStart = new Date("2026-08-01T10:00:00.000Z");
const reservationEnd = new Date("2026-08-05T10:00:00.000Z");
const productionStart = new Date("2026-08-02T08:00:00.000Z");
const productionEnd = new Date("2026-08-04T16:00:00.000Z");

test("complete production period inside the reservation period replaces it", () => {
  const result = resolveReservationPricingPeriod({
    startDate: reservationStart,
    endDate: reservationEnd,
    productionStartDate: productionStart,
    productionEndDate: productionEnd,
  });

  assert.equal(result.usesProductionPeriod, true);
  assert.equal(result.startDate, productionStart);
  assert.equal(result.endDate, productionEnd);
});

test("production period equal to reservation boundaries is accepted", () => {
  const result = resolveReservationPricingPeriod({
    startDate: reservationStart,
    endDate: reservationEnd,
    productionStartDate: reservationStart,
    productionEndDate: reservationEnd,
  });

  assert.equal(result.usesProductionPeriod, true);
  assert.equal(result.startDate, reservationStart);
  assert.equal(result.endDate, reservationEnd);
});

test("production start before reservation start falls back to the reservation period", () => {
  const result = resolveReservationPricingPeriod({
    startDate: reservationStart,
    endDate: reservationEnd,
    productionStartDate: new Date("2026-07-31T08:00:00.000Z"),
    productionEndDate: productionEnd,
  });

  assert.equal(result.usesProductionPeriod, false);
  assert.equal(result.startDate, reservationStart);
  assert.equal(result.endDate, reservationEnd);
});

test("production end after reservation end falls back to the reservation period", () => {
  const result = resolveReservationPricingPeriod({
    startDate: reservationStart,
    endDate: reservationEnd,
    productionStartDate: productionStart,
    productionEndDate: new Date("2026-08-06T08:00:00.000Z"),
  });

  assert.equal(result.usesProductionPeriod, false);
  assert.equal(result.startDate, reservationStart);
  assert.equal(result.endDate, reservationEnd);
});

test("only production start present falls back to the reservation period", () => {
  const result = resolveReservationPricingPeriod({
    startDate: reservationStart,
    endDate: reservationEnd,
    productionStartDate: productionStart,
    productionEndDate: null,
  });

  assert.equal(result.usesProductionPeriod, false);
  assert.equal(result.startDate, reservationStart);
  assert.equal(result.endDate, reservationEnd);
});

test("only production end present falls back to the reservation period", () => {
  const result = resolveReservationPricingPeriod({
    startDate: reservationStart,
    endDate: reservationEnd,
    productionStartDate: undefined,
    productionEndDate: productionEnd,
  });

  assert.equal(result.usesProductionPeriod, false);
  assert.equal(result.startDate, reservationStart);
  assert.equal(result.endDate, reservationEnd);
});

test("reversed production period falls back to the reservation period", () => {
  const result = resolveReservationPricingPeriod({
    startDate: reservationStart,
    endDate: reservationEnd,
    productionStartDate: productionEnd,
    productionEndDate: productionStart,
  });

  assert.equal(result.usesProductionPeriod, false);
  assert.equal(result.startDate, reservationStart);
  assert.equal(result.endDate, reservationEnd);
});

test("open-ended reservation does not switch even with a complete production period", () => {
  const result = resolveReservationPricingPeriod({
    startDate: reservationStart,
    endDate: null,
    productionStartDate: productionStart,
    productionEndDate: productionEnd,
  });

  assert.equal(result.usesProductionPeriod, false);
  assert.equal(result.startDate, reservationStart);
  assert.equal(result.endDate, null);
});

test("missing reservation start falls back to the reservation period", () => {
  const result = resolveReservationPricingPeriod({
    startDate: undefined,
    endDate: reservationEnd,
    productionStartDate: productionStart,
    productionEndDate: productionEnd,
  });

  assert.equal(result.usesProductionPeriod, false);
  assert.equal(result.startDate, undefined);
  assert.equal(result.endDate, reservationEnd);
});
