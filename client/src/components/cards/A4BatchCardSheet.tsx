import React from 'react';
import { Farmer } from '../../types';
import { FarmerDigitalIdCard } from './FarmerDigitalIdCard';
import { formatEthiopianDate } from '../../utils/ethiopianCalendar';

interface A4BatchCardSheetProps {
  farmers: Farmer[];
  qrMap: Record<string, string>;
  side?: 'front' | 'back' | 'both';
}

export const A4BatchCardSheet: React.FC<A4BatchCardSheetProps> = ({
  farmers,
  qrMap,
  side = 'both',
}) => {
  return (
    <div
      id="printable-batch-sheet"
      className="a4-sheet-container bg-white p-4 sm:p-[8mm] shadow-lg print:shadow-none print:p-[4mm] w-full max-w-[210mm] mx-auto"
    >
      {/* Cut guide header for print preview & A4 print */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[8pt] font-mono text-gray-500 pb-[2.5mm] border-b border-gray-300 mb-[4mm]">
        <span>
          Bahir Dar&apos;s Farmer Digital Fuel Coupon System · Dept. of Agriculture (A4 Cut Sheet)
        </span>
        <span>{formatEthiopianDate(new Date())}</span>
      </div>

      {side === 'both' ? (
        /* Each farmer on 1 row: Front on Left, Back on Right */
        <div className="space-y-[4.5mm]">
          {farmers.map((farmer, idx) => {
            const qrDataUrl = qrMap[farmer.id] || '';
            return (
              <div
                key={farmer.id || idx}
                className="batch-card-cell flex flex-col sm:flex-row print:flex-row items-center justify-center gap-[4mm] border border-dashed border-gray-300 p-[2mm] rounded-[3mm] bg-white"
              >
                <div className="relative">
                  <div className="text-[7pt] font-mono text-gray-400 mb-[1mm] print:hidden text-center">
                    {farmer.fullName} ({farmer.farmerCode}) — Front
                  </div>
                  <FarmerDigitalIdCard
                    farmer={farmer}
                    qrDataUrl={qrDataUrl}
                    side="front"
                    mode="print"
                  />
                </div>
                <div className="relative">
                  <div className="text-[7pt] font-mono text-gray-400 mb-[1mm] print:hidden text-center">
                    Back (QR)
                  </div>
                  <FarmerDigitalIdCard
                    farmer={farmer}
                    qrDataUrl={qrDataUrl}
                    side="back"
                    mode="print"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Single-side 2-column A4 cut grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-[6mm] gap-y-[5mm] justify-items-center">
          {farmers.map((farmer, idx) => {
            const qrDataUrl = qrMap[farmer.id] || '';
            return (
              <div
                key={farmer.id || idx}
                className="batch-card-cell relative border border-dashed border-gray-400 p-[1mm] rounded-[4mm] bg-white"
              >
                <div className="absolute top-[-1.5mm] left-[-1.5mm] w-[3mm] h-[3mm] border-t-2 border-l-2 border-gray-500 pointer-events-none" />
                <div className="absolute top-[-1.5mm] right-[-1.5mm] w-[3mm] h-[3mm] border-t-2 border-r-2 border-gray-500 pointer-events-none" />
                <div className="absolute bottom-[-1.5mm] left-[-1.5mm] w-[3mm] h-[3mm] border-b-2 border-l-2 border-gray-500 pointer-events-none" />
                <div className="absolute bottom-[-1.5mm] right-[-1.5mm] w-[3mm] h-[3mm] border-b-2 border-r-2 border-gray-500 pointer-events-none" />

                <FarmerDigitalIdCard
                  farmer={farmer}
                  qrDataUrl={qrDataUrl}
                  side={side}
                  mode="print"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
