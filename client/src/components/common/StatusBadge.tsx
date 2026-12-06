import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

interface StatusBadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, size = 'sm' }) => {
  const { t } = useLanguage();
  const norm = (status || '').toUpperCase();

  let colorClass = 'text-gray-700 bg-gray-100'; // Default gray

  if (['ACTIVE', 'ELIGIBLE', 'APPROVED', 'ACTIVE_APPROVED', 'CARD ISSUED', 'SUCCESS', 'COMPLETED', 'RECORDED', 'VERIFIED', 'RESOLVED', 'DISMISSED_NO_DISPENSE'].includes(norm)) {
    colorClass = 'text-[#117a54] bg-[#e5f7ef]';
  } else if (['UNDER_REVIEW', 'UNDER_INVESTIGATION', 'REVIEW', 'PENDING', 'PENDING TRADE', 'PARTIAL', 'PARTIALLY_APPROVED', 'PLANNED', 'SUBMITTED', 'REPORTED', 'OTHERS'].includes(norm)) {
    colorClass = 'text-[#9c650d] bg-[#fff3d8]';
  } else if (['ACTIVE_AUTH', 'DIESEL', 'ASSIGNED', 'CONFIRMED', 'VERIFIED_PHYSICAL_DISPENSE'].includes(norm)) {
    colorClass = 'text-[#2458d3] bg-[#eaf0ff]';
  } else if (['SUSPENDED', 'INELIGIBLE', 'REJECTED', 'SUSPENDED_REJECTED', 'BLOCKED', 'LOST', 'DEACTIVATED', 'EXHAUSTED', 'VOIDED'].includes(norm)) {
    colorClass = 'text-[#b12c39] bg-[#fdecef]';
  } else if (['RETURNED', 'REVOKED', 'TRANSFERRED'].includes(norm)) {
    colorClass = 'text-[#7c3aed] bg-[#f3e8ff]';
  }

  // Human-friendly label overrides
  const autoLabel: Record<string, string> = {
    SUBMITTED: 'Pending Review',
    UNDER_REVIEW: 'Under Review',
    PARTIALLY_APPROVED: 'Partial Approval',
    RETURNED: 'Returned',
    ACTIVE_AUTH: 'Authorized',
    ACTIVE_APPROVED: 'Active / Approved',
    SUSPENDED_REJECTED: 'Suspended / Rejected',
    OTHERS: 'Others',
  };

  const displayText = label || autoLabel[norm] || status.replace(/_/g, ' ');

  return (
    <span
      className={`inline-block font-semibold rounded-full capitalize whitespace-nowrap ${
        size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      } ${colorClass}`}
    >
      {t(displayText)}
    </span>
  );
};
