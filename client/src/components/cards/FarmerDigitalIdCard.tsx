import React from 'react';
import { Farmer, FarmerCard } from '../../types';
import { User } from 'lucide-react';
import { getAssetUrl } from '../../services/api';
import { handleLogoError } from '../../utils/branding';
import { formatEthiopianDate } from '../../utils/ethiopianCalendar';

interface FarmerDigitalIdCardProps {
  farmer: Farmer;
  card?: FarmerCard | null;
  qrDataUrl: string;
  side?: 'front' | 'back' | 'both';
  mode?: 'preview' | 'print';
}

export const FarmerDigitalIdCard: React.FC<FarmerDigitalIdCardProps> = ({
  farmer,
  card,
  qrDataUrl,
  side = 'both',
  mode = 'preview',
}) => {
  const activeCard = card || farmer.cards?.find((c) => c.status === 'ACTIVE') || farmer.cards?.[0];
  const cardSerial = activeCard?.cardSerialNumber || `BD-CARD-PENDING-${farmer.farmerCode}`;
  const isSuspended = farmer.eligibilityStatus === 'SUSPENDED';
  const isCardActive = activeCard?.status === 'ACTIVE' && farmer.eligibilityStatus === 'ELIGIBLE' && farmer.isActive;
  const statusLabel = isSuspended
    ? 'SUSPENDED'
    : !farmer.isActive
    ? 'INACTIVE'
    : activeCard?.status || 'ACTIVE';

  const statusBg =
    statusLabel === 'ACTIVE'
      ? 'bg-emerald-600 text-white'
      : statusLabel === 'SUSPENDED'
      ? 'bg-red-600 text-white'
      : 'bg-gray-600 text-white';

  const issueDateFormatted = formatEthiopianDate(activeCard?.issuedAt || new Date());

  const expiryDateFormatted = activeCard?.expiresAt
    ? formatEthiopianDate(activeCard.expiresAt)
    : '1 Year from Issue';

  // Photo URL resolution
  const photoUrl = farmer.photoUrl ? getAssetUrl(farmer.photoUrl) : null;

  const subCityLabel =
    farmer.subCity?.name || farmer.kebele?.subCity?.name || 'Bahir Dar';
  const kebeleLabel = farmer.kebele?.name || 'Bahir Dar Basin';
  const rawFuel = farmer.irrigationProfile?.pumpFuelType || 'Diesel';
  const fuelLabel =
    rawFuel === 'Both' || rawFuel === 'ሁለቱም'
      ? 'Both (ናፍጣ እና ቤንዚል)'
      : rawFuel === 'Benzene' || rawFuel === 'ቤንዚል' || rawFuel === 'ቤንዚን'
      ? 'Benzene (ቤንዚል)'
      : 'Diesel (ናፍጣ)';
  const genderLabel =
    farmer.gender === 'ሴት' || farmer.gender?.toLowerCase() === 'female'
      ? 'ሴት | Female'
      : 'ወንድ | Male';

  /* Front Card View — Ethiopian National ID (Fayda) inspired layout with Bahir Dar (Blue), Agriculture (Green), & Fuel (Amber/Gold) branding */
  const renderFront = () => (
    <div
      className="farmer-id-card farmer-id-card-front relative border border-slate-300 rounded-[3mm] overflow-hidden flex flex-col justify-between shadow-md print:shadow-none print:border-slate-400 select-none"
      style={{
        width: '85.6mm',
        height: '53.98mm',
        minWidth: '85.6mm',
        minHeight: '53.98mm',
        maxWidth: '85.6mm',
        maxHeight: '53.98mm',
        boxSizing: 'border-box',
        background:
          'radial-gradient(circle at 12% 18%, rgba(22, 134, 217, 0.14) 0%, transparent 45%), radial-gradient(circle at 18% 92%, rgba(46, 125, 50, 0.14) 0%, transparent 48%), radial-gradient(circle at 92% 78%, rgba(245, 158, 11, 0.14) 0%, transparent 46%), linear-gradient(135deg, #f4f9ff 0%, #f5fbf6 52%, #fffaf0 100%)',
      }}
    >
      {/* Bahir Dar (Lake Tana Blue) · Agriculture (Green) · Fuel (Gold) Guilloche Wave Pattern */}
      <svg
        viewBox="0 0 340 215"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none select-none opacity-20"
        aria-hidden="true"
      >
        <path
          d="M-10,165 C65,125 145,195 235,148 C285,122 320,138 355,122"
          fill="none"
          stroke="#1686D9"
          strokeWidth="1.4"
        />
        <path
          d="M-10,175 C75,138 152,202 245,158 C292,135 325,148 355,134"
          fill="none"
          stroke="#2E7D32"
          strokeWidth="1.3"
        />
        <path
          d="M-10,185 C85,150 160,210 255,168 C298,148 330,158 355,146"
          fill="none"
          stroke="#D97706"
          strokeWidth="1.2"
        />
        <circle cx="292" cy="54" r="36" fill="none" stroke="#1686D9" strokeWidth="0.7" strokeDasharray="3 2" />
        <circle cx="292" cy="54" r="26" fill="none" stroke="#2E7D32" strokeWidth="0.7" strokeDasharray="2 2" />
      </svg>

      {/* Subtle Background Security Watermark */}
      <div className="absolute inset-0 pointer-events-none select-none opacity-[0.05] flex items-center justify-center">
        <img src="/branding/dfcs-logo.png" alt="" className="w-[46mm] h-[46mm] object-contain" />
      </div>

      {/* Top Branding Bar: Bahir Dar Blue -> Agriculture Green -> Fuel Amber */}
      <div className="h-[1.1mm] w-full bg-gradient-to-r from-[#12315B] via-[#2E7D32] to-[#D97706] shrink-0 relative z-10" />

      {/* Top Header Row (National ID style: Emblem left, Bilingual Title center, System Logo right) */}
      <div className="relative z-10 px-[2.8mm] pt-[1.3mm] pb-[1.1mm] flex items-center justify-between border-b border-slate-200/80 bg-white/75 backdrop-blur-[1px] shrink-0">
        <img
          src="/branding/official-bureau-emblem.jpg"
          alt="Department of Agriculture Emblem"
          className="w-[7.2mm] h-[7.2mm] object-contain rounded-full border border-slate-200 bg-white p-[0.2mm] shrink-0"
          onError={handleLogoError}
        />
        <div className="text-center px-[1.5mm] min-w-0 flex-1">
          <div className="text-[7pt] font-extrabold text-[#12315B] leading-none truncate">
            የባሕር ዳር ከተማ አስተዳደር ግብርና መምሪያ
          </div>
          <div className="text-[5.2pt] font-bold text-slate-600 tracking-tight leading-none mt-[0.6mm] truncate">
            Bahir Dar City Administration Department of Agriculture
          </div>
        </div>
        <img
          src="/branding/dfcs-logo.png"
          alt="DFCS Logo"
          className="h-[7.2mm] max-w-[14mm] object-contain shrink-0"
          onError={handleLogoError}
        />
      </div>

      {/* Card Body with Left Vertical Issue Date Strip */}
      <div className="relative z-10 flex-1 flex items-stretch px-[1.5mm] py-[1.4mm] gap-[1.5mm] min-h-0">
        {/* Vertical Date of Issue strip along left edge (matching National ID) */}
        <div className="w-[3mm] shrink-0 flex items-center justify-center overflow-hidden">
          <span
            className="text-[4pt] font-semibold text-slate-500 whitespace-nowrap tracking-tight"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            የተሰጠበት ቀን | Issued: <strong className="text-slate-700">{issueDateFormatted}</strong>
          </span>
        </div>

        {/* Farmer Portrait Photo */}
        <div className="w-[22.5mm] h-[29.5mm] self-center shrink-0 bg-slate-100 border border-slate-300 rounded-[1.2mm] overflow-hidden flex flex-col items-center justify-center relative shadow-2xs">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={farmer.fullName}
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="flex flex-col items-center justify-center p-1 text-center h-full w-full bg-slate-100">
              <User size={24} className="text-slate-400 mb-0.5" />
              <span className="text-[4.2pt] font-bold text-amber-700 bg-amber-100 px-1 py-0.5 rounded leading-none border border-amber-300">
                NO PHOTO
              </span>
            </div>
          )}
        </div>

        {/* Center Stacked Data Fields (National ID arrangement) */}
        <div className="flex-1 min-w-0 flex flex-col justify-between py-[0.3mm] pr-[1mm]">
          {/* Full Name */}
          <div>
            <div className="text-[4.4pt] font-medium text-slate-400 leading-none">
              ሙሉ ስም | Full Name
            </div>
            <div className="text-[7.8pt] font-extrabold text-slate-900 leading-tight truncate mt-[0.4mm]">
              {farmer.fullName}
            </div>
          </div>

          {/* Sex & Land Size */}
          <div className="grid grid-cols-2 gap-x-[1.5mm]">
            <div>
              <div className="text-[4.3pt] font-medium text-slate-400 leading-none">
                ጾታ | Sex
              </div>
              <div className="text-[5.8pt] font-bold text-slate-800 leading-tight mt-[0.3mm] truncate">
                {genderLabel}
              </div>
            </div>
            <div>
              <div className="text-[4.3pt] font-medium text-slate-400 leading-none">
                የመሬት ስፋት | Land
              </div>
              <div className="text-[5.8pt] font-bold text-slate-800 leading-tight mt-[0.3mm]">
                {farmer.irrigationProfile?.landSizeHectares || '—'} ha
              </div>
            </div>
          </div>

          {/* Pump Fuel Type */}
          <div>
            <div className="text-[4.3pt] font-medium text-slate-400 leading-none">
              የነዳጅ አይነት | Fuel Type
            </div>
            <div className="text-[5.8pt] font-bold text-[#12315B] leading-tight mt-[0.3mm] truncate">
              {fuelLabel}
            </div>
          </div>

          {/* Date of Expiry */}
          <div>
            <div className="text-[4.3pt] font-medium text-slate-400 leading-none">
              የሚያበቃበት ቀን | Date of Expiry
            </div>
            <div className="text-[5.6pt] font-bold text-slate-800 leading-tight mt-[0.3mm]">
              {expiryDateFormatted}
            </div>
          </div>

          {/* Farmer ID / FAN-style block + Status */}
          <div className="flex items-center justify-between gap-[1.5mm] pt-[0.6mm] border-t border-slate-200/80">
            <div className="flex items-center gap-[1.2mm] min-w-0">
              <span className="text-[4.3pt] font-bold text-slate-400 uppercase leading-none">ID</span>
              <span className="font-mono text-[6.8pt] font-black text-slate-900 tracking-wide">
                {farmer.farmerCode}
              </span>
            </div>
            <span className={`text-[4.2pt] font-bold px-[1.3mm] py-[0.2mm] rounded uppercase tracking-wider ${statusBg}`}>
              {statusLabel}
            </span>
          </div>
        </div>

        {/* Bottom-Right Ghost Photo & DFCS Mark (matching National ID right corner) */}
        <div className="w-[10.5mm] shrink-0 flex flex-col items-center justify-end pb-[0.5mm] gap-[0.8mm]">
          <div className="text-[5pt] font-black tracking-tight text-[#12315B]/60 leading-none">
            DFCS
          </div>
          <div className="w-[9.5mm] h-[11.5mm] rounded-[0.8mm] overflow-hidden border border-slate-200/70 bg-slate-100/60 opacity-45 flex items-center justify-center">
            {photoUrl ? (
              <img src={photoUrl} alt="" className="w-full h-full object-cover grayscale" />
            ) : (
              <User size={12} className="text-slate-400" />
            )}
          </div>
        </div>
      </div>

      {/* Front Bottom Purpose Notice */}
      <div className="relative z-10 px-[2.5mm] py-[0.7mm] bg-white/80 border-t border-slate-200/70 text-center shrink-0">
        <p className="text-[4.8pt] font-bold text-[#12315B] leading-none m-0">
          የመስኖ ስራ ለተሠማሩ አርሶ አድሮች የነዳጅ መቅጃ ብቻ የተዘጋጀ!
        </p>
      </div>

      {/* Bottom Branding Accent Line: Bahir Dar Blue · Agriculture Green · Fuel Gold */}
      <div className="h-[1.2mm] w-full bg-gradient-to-r from-[#1686D9] via-[#2E7D32] to-[#F59E0B] shrink-0 relative z-10" />
    </div>
  );

  /* Back Card View — Ethiopian National ID (Fayda) inspired layout with Bahir Dar, Agriculture & Fuel branding */
  const renderBack = () => (
    <div
      className="farmer-id-card farmer-id-card-back relative border border-slate-300 rounded-[3mm] overflow-hidden flex flex-col justify-between shadow-md print:shadow-none print:border-slate-400 select-none"
      style={{
        width: '85.6mm',
        height: '53.98mm',
        minWidth: '85.6mm',
        minHeight: '53.98mm',
        maxWidth: '85.6mm',
        maxHeight: '53.98mm',
        boxSizing: 'border-box',
        background:
          'radial-gradient(circle at 8% 20%, rgba(46, 125, 50, 0.12) 0%, transparent 45%), radial-gradient(circle at 88% 15%, rgba(22, 134, 217, 0.12) 0%, transparent 45%), radial-gradient(circle at 75% 88%, rgba(245, 158, 11, 0.11) 0%, transparent 46%), linear-gradient(135deg, #f5fbf6 0%, #f4f9ff 55%, #fffaf0 100%)',
      }}
    >
      {/* Top Branding Bar */}
      <div className="h-[1mm] w-full bg-gradient-to-r from-[#12315B] via-[#2E7D32] to-[#D97706] shrink-0 relative z-10" />

      {/* Main Body: Left Address/Phone/ID column + Right Large QR Code */}
      <div className="relative z-10 px-[3.2mm] pt-[2mm] pb-[1.5mm] flex-1 flex items-stretch justify-between gap-[2.5mm] min-h-0">
        {/* Left Info Column */}
        <div className="flex-1 min-w-0 flex flex-col justify-between py-[0.4mm]">
          <div className="space-y-[1.4mm]">
            {/* Phone Number */}
            <div>
              <div className="text-[4.4pt] font-medium text-slate-400 leading-none">
                ስልክ | Phone Number
              </div>
              <div className="text-[6.8pt] font-extrabold text-slate-900 font-mono leading-tight mt-[0.4mm]">
                {farmer.phone || '—'}
              </div>
            </div>

            {/* Address (Bahir Dar -> Sub-City -> Kebele) */}
            <div>
              <div className="text-[4.4pt] font-medium text-slate-400 leading-none">
                አድራሻ | Address
              </div>
              <div className="text-[5.8pt] font-bold text-slate-800 leading-snug mt-[0.4mm]">
                <div className="truncate">ባህር ዳር | Bahir Dar</div>
                <div className="truncate text-slate-700">{subCityLabel}</div>
                <div className="truncate text-slate-700">{kebeleLabel}</div>
              </div>
            </div>
          </div>

          {/* Farmer ID */}
          <div className="pt-[1mm] border-t border-slate-200/80">
            <div className="text-[4.2pt] font-medium text-slate-400 leading-none">
              የገበሬ መለያ | Farmer ID
            </div>
            <div className="font-mono text-[6.5pt] font-extrabold text-[#12315B] leading-tight mt-[0.3mm] truncate">
              {farmer.farmerCode}
            </div>
          </div>
        </div>

        {/* Right Large High-Contrast QR Code (National ID style) */}
        <div className="w-[37mm] shrink-0 flex flex-col items-center justify-center">
          <div className="w-[35mm] h-[35mm] bg-white border border-slate-200 rounded-[1.5mm] p-[1.2mm] flex items-center justify-center shadow-2xs">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR Code" className="w-full h-full object-contain" />
            ) : (
              <div className="text-[5pt] text-slate-400 text-center">Loading QR...</div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Legal Footer + SN (National ID style) */}
      <div className="bg-slate-50/90 text-slate-500 text-[3.8pt] px-[3.2mm] py-[1.1mm] border-t border-slate-200 flex justify-between items-center gap-2 shrink-0">
        <span className="leading-tight truncate">
          ይህ ካርድ ሲጠፋ ለግብርና መምሪያ ያሳውቁ (0582262985) · If lost, return to Dept. of Agriculture (Tel: 0582262985).
        </span>
        <span className="font-mono font-bold text-slate-700 shrink-0">
          SN {cardSerial}
        </span>
      </div>
    </div>
  );

  return (
    <div className={`farmer-card-wrapper inline-flex flex-wrap gap-4 items-center justify-center ${mode === 'print' ? 'print-mode' : ''}`}>
      {(side === 'front' || side === 'both') && (
        <div className="card-container-front">{renderFront()}</div>
      )}
      {(side === 'back' || side === 'both') && (
        <div className="card-container-back">{renderBack()}</div>
      )}
    </div>
  );
};
