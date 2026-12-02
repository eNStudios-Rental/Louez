export interface BulkDiscountLine {
  lineId: string;
  name: string;
  quantity: number;
  duration: number;
  currentUnitPrice: number;
  bulkDiscountBaseUnitPrice?: number;
  bulkDiscountPercent?: number;
}

export interface BulkDiscountPreviewLine extends BulkDiscountLine {
  beforeAmount: number;
  discountAmount: number;
  finalAmount: number;
  finalUnitPrice: number;
}

const roundMoney = (amount: number) => Math.round(amount * 100) / 100;

export function isValidBulkDiscountPercentage(percentage: number | null): percentage is number {
  return percentage != null && Number.isFinite(percentage) && percentage > 0 && percentage <= 100;
}

export function buildBulkDiscountPreview(
  lines: BulkDiscountLine[],
  percentage: number,
): BulkDiscountPreviewLine[] {
  if (!isValidBulkDiscountPercentage(percentage)) {
    return [];
  }

  return lines.map((line) => {
    const beforeAmount = roundMoney(line.currentUnitPrice * line.quantity * line.duration);
    const finalUnitPrice = roundMoney(line.currentUnitPrice * (1 - percentage / 100));
    const finalAmount = roundMoney(finalUnitPrice * line.quantity * line.duration);

    return {
      ...line,
      beforeAmount,
      discountAmount: roundMoney(Math.max(0, beforeAmount - finalAmount)),
      finalAmount,
      finalUnitPrice,
    };
  });
}

export function calculateBulkDiscountAmount(lines: BulkDiscountLine[]): number {
  return roundMoney(
    lines.reduce((total, line) => {
      const baseUnitPrice = line.bulkDiscountBaseUnitPrice ?? line.currentUnitPrice;
      const lineDiscount = Math.max(
        0,
        roundMoney((baseUnitPrice - line.currentUnitPrice) * line.quantity * line.duration),
      );

      return total + lineDiscount;
    }, 0),
  );
}

export function getCommonBulkDiscountPercentage(lines: BulkDiscountLine[]): number | null {
  const percentages = lines.flatMap((line) => {
    const baseUnitPrice = line.bulkDiscountBaseUnitPrice;
    if (
      baseUnitPrice == null ||
      baseUnitPrice <= 0 ||
      (line.bulkDiscountPercent == null && line.currentUnitPrice >= baseUnitPrice)
    ) {
      return [];
    }

    return [
      line.bulkDiscountPercent ??
        Math.round(((baseUnitPrice - line.currentUnitPrice) / baseUnitPrice) * 10000) / 100,
    ];
  });

  if (percentages.length === 0) {
    return null;
  }

  const minPercentage = Math.min(...percentages);
  const maxPercentage = Math.max(...percentages);
  return maxPercentage - minPercentage < 0.01
    ? Math.round(
        (percentages.reduce((total, percentage) => total + percentage, 0) / percentages.length) *
          100,
      ) / 100
    : null;
}
