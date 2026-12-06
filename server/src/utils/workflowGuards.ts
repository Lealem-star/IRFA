export function reviewItemIdsAreValid(
  itemIds: readonly string[],
  requestItemIds: readonly string[]
): boolean {
  if (new Set(itemIds).size !== itemIds.length) return false;

  const requestItemIdSet = new Set(requestItemIds);
  return itemIds.every((itemId) => requestItemIdSet.has(itemId));
}

export function kebeleBelongsToSubCity(
  kebeleSubCityId: string | null | undefined,
  subCityId: string | null | undefined
): boolean {
  return Boolean(kebeleSubCityId && subCityId && kebeleSubCityId === subCityId);
}
