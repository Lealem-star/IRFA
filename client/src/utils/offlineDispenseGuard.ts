export const OFFLINE_DISPENSE_DISABLED_MESSAGE =
  'Physical fuel dispensing is disabled while offline. Reconnect to the server and re-scan the farmer card.';

export function canAttemptPhysicalDispense(params: {
  isOnline: boolean;
  verificationToken?: string | null;
}): boolean {
  if (!params.isOnline) return false;
  if (!params.verificationToken || params.verificationToken === 'OFFLINE_CACHED') return false;
  return true;
}
