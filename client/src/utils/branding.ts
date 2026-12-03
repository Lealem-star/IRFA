import React from 'react';

const FALLBACK_LOGO_PATH = '/branding/irfa-logo.png';

/**
 * Safe image onError handler that falls back once to the secondary branding logo
 * and stops retrying if the fallback also fails (prevents infinite ERR_INTERNET_DISCONNECTED loops).
 */
export function handleLogoError(e: React.SyntheticEvent<HTMLImageElement>): void {
  const img = e.currentTarget;
  if (img.dataset.fallbackApplied === '1') {
    img.onerror = null;
    img.style.visibility = 'hidden';
    return;
  }
  img.dataset.fallbackApplied = '1';
  img.onerror = () => {
    img.onerror = null;
    img.style.visibility = 'hidden';
  };
  img.src = FALLBACK_LOGO_PATH;
}
