export interface ReservationPricingPeriodInput {
  startDate: Date | undefined;
  endDate: Date | null | undefined;
  productionStartDate?: Date | null;
  productionEndDate?: Date | null;
}

export interface ReservationPricingPeriod {
  startDate: Date | undefined;
  endDate: Date | null | undefined;
  usesProductionPeriod: boolean;
}

/**
 * Resolve the period used for pricing calculations.
 *
 * The production period takes over pricing only when the reservation itself
 * has a complete period (not open-ended), both production dates are valid
 * `Date` instances forming a non-reversed range (`end >= start`), and the
 * production period lies within the reservation period. Otherwise the
 * reservation period is returned unchanged.
 */
export function resolveReservationPricingPeriod(
  input: ReservationPricingPeriodInput,
): ReservationPricingPeriod {
  const { startDate, endDate, productionStartDate, productionEndDate } = input;

  if (
    !(startDate instanceof Date) ||
    !(endDate instanceof Date) ||
    !(productionStartDate instanceof Date) ||
    !(productionEndDate instanceof Date)
  ) {
    return { startDate, endDate, usesProductionPeriod: false };
  }

  const reservationStart = startDate.getTime();
  const reservationEnd = endDate.getTime();
  const productionStart = productionStartDate.getTime();
  const productionEnd = productionEndDate.getTime();

  const productionIsValid =
    productionEnd >= productionStart &&
    productionStart >= reservationStart &&
    productionEnd <= reservationEnd;

  if (!productionIsValid) {
    return { startDate, endDate, usesProductionPeriod: false };
  }

  return {
    startDate: productionStartDate,
    endDate: productionEndDate,
    usesProductionPeriod: true,
  };
}
