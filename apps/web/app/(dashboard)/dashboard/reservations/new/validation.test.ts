import assert from "node:assert/strict";
import { test } from "node:test";

import { createManualReservationSchema } from "./validation";

const translate = (key: string) => key;
const validValues = {
  customerId: "customer-1",
  startDate: new Date("2026-07-02T07:00:00.000Z"),
  endDate: new Date("2026-07-04T17:00:00.000Z"),
  hasNoEndTime: false,
  productionStartDate: undefined,
  productionEndDate: undefined,
  internalTitle: "",
  internalNotes: "",
};
const validReservation = { ...validValues, bookedByName: "Jan Kowalski" };

test("manual reservation creation requires a non-empty booking person", () => {
  const schema = createManualReservationSchema(translate);

  assert.equal(schema.safeParse(validValues).success, false);
  assert.equal(schema.safeParse({ ...validValues, bookedByName: "   " }).success, false);

  const result = schema.safeParse({ ...validValues, bookedByName: "  Jan Kowalski  " });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.bookedByName, "Jan Kowalski");
  }
});

test("allows omitting the optional production period", () => {
  const schema = createManualReservationSchema(translate);

  const result = schema.safeParse(validReservation);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.productionStartDate, undefined);
    assert.equal(result.data.productionEndDate, undefined);
  }
});

test("rejects a production period with only a start date", () => {
  const schema = createManualReservationSchema(translate);

  const result = schema.safeParse({
    ...validReservation,
    productionStartDate: new Date("2026-07-03T08:00:00.000Z"),
    productionEndDate: undefined,
  });

  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(
      result.error.issues.some(
        (issue) =>
          issue.path[0] === "productionEndDate" && issue.message === translate("required"),
      ),
    );
  }
});

test("rejects a production period with only an end date", () => {
  const schema = createManualReservationSchema(translate);

  const result = schema.safeParse({
    ...validReservation,
    productionStartDate: undefined,
    productionEndDate: new Date("2026-07-03T08:00:00.000Z"),
  });

  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(
      result.error.issues.some(
        (issue) =>
          issue.path[0] === "productionStartDate" && issue.message === translate("required"),
      ),
    );
  }
});

test("accepts a complete production period within the reservation period", () => {
  const schema = createManualReservationSchema(translate);

  const result = schema.safeParse({
    ...validReservation,
    productionStartDate: new Date("2026-07-03T08:00:00.000Z"),
    productionEndDate: new Date("2026-07-04T08:00:00.000Z"),
  });

  assert.equal(result.success, true);
});

test("accepts a production period matching the reservation boundaries", () => {
  const schema = createManualReservationSchema(translate);

  const result = schema.safeParse({
    ...validReservation,
    productionStartDate: validReservation.startDate,
    productionEndDate: validReservation.endDate,
  });

  assert.equal(result.success, true);
});

test("rejects a reversed production period", () => {
  const schema = createManualReservationSchema(translate);

  const result = schema.safeParse({
    ...validReservation,
    productionStartDate: new Date("2026-07-04T08:00:00.000Z"),
    productionEndDate: new Date("2026-07-03T08:00:00.000Z"),
  });

  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(
      result.error.issues.some(
        (issue) =>
          issue.path[0] === "productionEndDate" &&
          issue.message === translate("endDateBeforeStart"),
      ),
    );
  }
});

test("rejects a production period starting before the reservation starts", () => {
  const schema = createManualReservationSchema(translate);

  const result = schema.safeParse({
    ...validReservation,
    productionStartDate: new Date("2026-07-01T08:00:00.000Z"),
    productionEndDate: new Date("2026-07-03T08:00:00.000Z"),
  });

  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(
      result.error.issues.some(
        (issue) =>
          issue.path[0] === "productionStartDate" && issue.message === translate("dateRange"),
      ),
    );
  }
});

test("rejects a production period ending after the reservation ends", () => {
  const schema = createManualReservationSchema(translate);

  const result = schema.safeParse({
    ...validReservation,
    productionStartDate: new Date("2026-07-03T08:00:00.000Z"),
    productionEndDate: new Date("2026-07-05T08:00:00.000Z"),
  });

  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(
      result.error.issues.some(
        (issue) =>
          issue.path[0] === "productionEndDate" && issue.message === translate("dateRange"),
      ),
    );
  }
});

test("open-ended reservations only apply the production lower bound", () => {
  const schema = createManualReservationSchema(translate);
  const openEndedReservation = {
    ...validReservation,
    endDate: undefined,
    hasNoEndTime: true,
  };

  const validResult = schema.safeParse({
    ...openEndedReservation,
    productionStartDate: new Date("2026-07-02T09:00:00.000Z"),
    productionEndDate: new Date("2026-07-10T09:00:00.000Z"),
  });
  assert.equal(validResult.success, true);

  const invalidResult = schema.safeParse({
    ...openEndedReservation,
    productionStartDate: new Date("2026-07-01T09:00:00.000Z"),
    productionEndDate: new Date("2026-07-10T09:00:00.000Z"),
  });
  assert.equal(invalidResult.success, false);
  if (!invalidResult.success) {
    assert.ok(
      invalidResult.error.issues.some(
        (issue) =>
          issue.path[0] === "productionStartDate" && issue.message === translate("dateRange"),
      ),
    );
  }
});
