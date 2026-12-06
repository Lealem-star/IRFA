export type DispenseQuantityError =
  | 'POSITIVE_QUANTITY_REQUIRED'
  | 'MAX_TWO_DECIMAL_PLACES'
  | 'AUTHORIZATION_BALANCE_EXCEEDED'
  | 'MONTHLY_ALLOCATION_EXCEEDED'
  | 'INVALID_AVAILABLE_BALANCE';

export function validateDispenseQuantity(
  quantity: number,
  authorizationRemaining: number,
  monthlyRemaining: number
): DispenseQuantityError | null {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return 'POSITIVE_QUANTITY_REQUIRED';
  }

  if (!/^\d+(?:\.\d{1,2})?$/.test(String(quantity))) {
    return 'MAX_TWO_DECIMAL_PLACES';
  }

  if (
    !Number.isFinite(authorizationRemaining) ||
    authorizationRemaining < 0 ||
    !Number.isFinite(monthlyRemaining) ||
    monthlyRemaining < 0
  ) {
    return 'INVALID_AVAILABLE_BALANCE';
  }

  if (quantity > authorizationRemaining) {
    return 'AUTHORIZATION_BALANCE_EXCEEDED';
  }

  if (quantity > monthlyRemaining) {
    return 'MONTHLY_ALLOCATION_EXCEEDED';
  }

  return null;
}
