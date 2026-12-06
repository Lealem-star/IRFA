export function isValidDispenseQuantity(quantity: number): boolean {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return false;
  }

  const [coefficient, exponentText] = quantity.toString().toLowerCase().split('e');
  const decimalPlaces = coefficient.split('.')[1]?.length || 0;
  const exponent = exponentText ? Number(exponentText) : 0;

  return Math.max(0, decimalPlaces - exponent) <= 2;
}
