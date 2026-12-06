export interface ReceiptStatusPresentation {
  isConfirmed: boolean;
  bannerTone: 'emerald' | 'amber' | 'rose';
  eyebrow: string;
  headline: string;
  documentLabel: string;
}

export function getReceiptStatusPresentation(status?: string): ReceiptStatusPresentation {
  const norm = (status || 'COMPLETED').toUpperCase();

  if (norm === 'PENDING_SYNC') {
    return {
      isConfirmed: false,
      bannerTone: 'amber',
      eyebrow: 'Provisional Offline Record',
      headline: 'PROVISIONAL — PENDING SYNC',
      documentLabel: 'Provisional Offline Dispensing Record (Not Server-Confirmed)',
    };
  }

  if (norm === 'FAILED' || norm === 'REJECTED') {
    return {
      isConfirmed: false,
      bannerTone: 'rose',
      eyebrow: 'Synchronization Failed',
      headline: 'SYNC FAILED — NOT CONFIRMED',
      documentLabel: 'Failed Offline Dispensing Record (Not Server-Confirmed)',
    };
  }

  if (norm === 'SYNCED') {
    return {
      isConfirmed: true,
      bannerTone: 'emerald',
      eyebrow: 'Synchronized & Confirmed',
      headline: 'DISPENSING COMPLETED SUCCESSFULLY',
      documentLabel: 'Official Fuel Coupon Dispensing Receipt',
    };
  }

  return {
    isConfirmed: true,
    bannerTone: 'emerald',
    eyebrow: 'Transaction Complete',
    headline: 'DISPENSING COMPLETED SUCCESSFULLY',
    documentLabel: 'Official Fuel Coupon Dispensing Receipt',
  };
}
