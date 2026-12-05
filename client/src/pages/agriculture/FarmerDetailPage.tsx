import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import api, { getAssetUrl } from '../../services/api';
import { Farmer } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FarmerDigitalIdCard } from '../../components/cards/FarmerDigitalIdCard';
import { printFarmerCardDocument } from '../../utils/print';
import { formatEthiopianDate, formatPeriod } from '../../utils/ethiopianCalendar';
import {
  ArrowLeft,
  QrCode,
  CheckCircle,
  AlertTriangle,
  Layers,
  Receipt,
  Printer,
  RefreshCw,
  Phone,
  MapPin,
  Flame,
  Camera,
  Upload,
  User,
  Edit3,
  X,
  Save,
  Fuel,
  Check,
  Calendar,
  Sparkles,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useLanguage } from '../../context/LanguageContext';

export const FarmerDetailPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [farmer, setFarmer] = useState<Farmer | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [actionLoading, setActionLoading] = useState(false);
  const [cardSide, setCardSide] = useState<'front' | 'back' | 'both'>('front');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Metadata for sub-cities and kebeles
  const [subCities, setSubCities] = useState<any[]>([]);
  const [kebeles, setKebeles] = useState<any[]>([]);

  // Profile & Quota Editing State
  const [showEditModal, setShowEditModal] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  const [editFormData, setEditFormData] = useState({
    fullName: '',
    gender: 'ወንድ',
    phone: '',
    nationalId: '',
    subCityId: '',
    kebeleId: '',
    landSizeHectares: '',
    primaryCrops: '',
    pumpFuelType: 'Diesel',
    declaredFuelLiters: '',
    declaredDieselLiters: '',
    declaredBenzeneLiters: '',
    waterSource: 'LAKE_TANA',
    waterSourceDetail: '',
    pumpHorsepower: '',
    pumpModel: '',
    irrigationSeason: 'Bega / Dry Season 2026',
  });

  const fetchFarmer = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/farmers/${id}`);
      if (res.data.success) {
        setFarmer(res.data.farmer);

        // Generate QR code data URL
        const activeCard = res.data.farmer.cards?.find((c: any) => c.status === 'ACTIVE') || res.data.farmer.cards?.[0];
        const token = activeCard ? activeCard.qrToken : res.data.farmer.farmerCode;
        const url = await QRCode.toDataURL(token, { width: 180, margin: 1 });
        setQrDataUrl(url);
      }
    } catch (err) {
      console.error('Failed to load farmer dossier', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFarmer();
  }, [id]);

  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        const [scRes, kbRes] = await Promise.all([
          api.get('/meta/sub-cities'),
          api.get('/meta/kebeles'),
        ]);
        if (scRes.data.success) setSubCities(scRes.data.subCities);
        if (kbRes.data.success) setKebeles(kbRes.data.kebeles);
      } catch (err) {
        console.warn('Failed to load municipal metadata', err);
      }
    };
    fetchMetadata();
  }, []);

  const openEditModal = () => {
    if (!farmer) return;
    const profile = farmer.irrigationProfile;
    const fuelType = profile?.pumpFuelType || (farmer as any).pumpFuelType || 'Diesel';
    const normFuelType =
      fuelType === 'Both' || fuelType === 'ሁለቱም'
        ? 'Both'
        : fuelType === 'Benzene' || fuelType === 'ቤንዚል' || fuelType === 'ቤንዚን'
        ? 'Benzene'
        : 'Diesel';

    const farmerSubCityId =
      farmer.subCityId ||
      farmer.kebele?.subCityId ||
      (kebeles.find((k: any) => k.id === farmer.kebeleId)?.subCityId) ||
      '';

    setEditFormData({
      fullName: farmer.fullName || '',
      gender: farmer.gender || 'ወንድ',
      phone: farmer.phone || '',
      nationalId: farmer.nationalId || '',
      subCityId: farmerSubCityId,
      kebeleId: farmer.kebeleId || '',
      landSizeHectares: profile?.landSizeHectares ? String(profile.landSizeHectares) : '',
      primaryCrops: profile?.primaryCrops || '',
      pumpFuelType: normFuelType,
      declaredFuelLiters: farmer.declaredFuelLiters ? String(farmer.declaredFuelLiters) : profile?.declaredFuelLiters ? String(profile.declaredFuelLiters) : '',
      declaredDieselLiters: farmer.declaredDieselLiters ? String(farmer.declaredDieselLiters) : profile?.declaredDieselLiters ? String(profile.declaredDieselLiters) : '',
      declaredBenzeneLiters: farmer.declaredBenzeneLiters ? String(farmer.declaredBenzeneLiters) : profile?.declaredBenzeneLiters ? String(profile.declaredBenzeneLiters) : '',
      waterSource: profile?.waterSource || 'LAKE_TANA',
      waterSourceDetail: profile?.waterSourceDetail || '',
      pumpHorsepower: profile?.pumpHorsepower || '',
      pumpModel: profile?.pumpModel || '',
      irrigationSeason: profile?.irrigationSeason || 'Bega / Dry Season 2026',
    });
    setEditErrors({});
    setShowEditModal(true);
  };

  useEffect(() => {
    if (farmer && searchParams.get('edit') === '1') {
      openEditModal();
      setSearchParams({}, { replace: true });
    }
  }, [farmer, searchParams]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmer) return;

    const errors: Record<string, string> = {};
    if (!editFormData.fullName.trim() || editFormData.fullName.trim().length < 2) {
      errors.fullName = 'Full name is required (ቢያንስ 2 ፊደላት)';
    }
    if (!editFormData.phone.trim()) {
      errors.phone = 'Phone number is required / ስልክ ቁጥር ያስፈልጋል';
    }
    const landSize = parseFloat(editFormData.landSizeHectares);
    if (isNaN(landSize) || landSize <= 0) {
      errors.landSizeHectares = 'Valid farm size is required / ትክክለኛ የማሳ ስፋት ያስገቡ';
    }

    if (editFormData.pumpFuelType === 'Both') {
      const dL = parseFloat(editFormData.declaredDieselLiters);
      const bL = parseFloat(editFormData.declaredBenzeneLiters);
      if (isNaN(dL) || dL <= 0) {
        errors.declaredDieselLiters = 'Required diesel liters must be greater than 0';
      }
      if (isNaN(bL) || bL <= 0) {
        errors.declaredBenzeneLiters = 'Required benzene liters must be greater than 0';
      }
    } else {
      const qL = parseFloat(editFormData.declaredFuelLiters);
      if (isNaN(qL) || qL <= 0) {
        errors.declaredFuelLiters = 'Required fuel liters must be greater than 0';
      }
    }

    if (Object.keys(errors).length > 0) {
      setEditErrors(errors);
      return;
    }

    setSavingProfile(true);
    setEditErrors({});

    try {
      const payload: any = {
        fullName: editFormData.fullName.trim(),
        gender: editFormData.gender,
        phone: editFormData.phone.trim(),
        nationalId: editFormData.nationalId.trim() ? editFormData.nationalId.trim().toUpperCase() : null,
        subCityId: editFormData.subCityId || undefined,
        kebeleId: editFormData.kebeleId || undefined,
        landSizeHectares: landSize,
        primaryCrops: editFormData.primaryCrops.trim() || 'Vegetables',
        pumpFuelType: editFormData.pumpFuelType,
        waterSource: editFormData.waterSource,
        waterSourceDetail: editFormData.waterSourceDetail.trim() || null,
        pumpHorsepower: editFormData.pumpHorsepower.trim() || null,
        pumpModel: editFormData.pumpModel.trim() || null,
        irrigationSeason: editFormData.irrigationSeason.trim() || 'Bega / Dry Season 2026',
      };

      if (editFormData.pumpFuelType === 'Both') {
        const dL = parseFloat(editFormData.declaredDieselLiters);
        const bL = parseFloat(editFormData.declaredBenzeneLiters);
        payload.declaredDieselLiters = dL;
        payload.declaredBenzeneLiters = bL;
        payload.declaredFuelLiters = dL + bL;
      } else if (editFormData.pumpFuelType === 'Benzene') {
        const bL = parseFloat(editFormData.declaredFuelLiters);
        payload.declaredBenzeneLiters = bL;
        payload.declaredFuelLiters = bL;
        payload.declaredDieselLiters = null;
      } else {
        const dL = parseFloat(editFormData.declaredFuelLiters);
        payload.declaredDieselLiters = dL;
        payload.declaredFuelLiters = dL;
        payload.declaredBenzeneLiters = null;
      }

      const res = await api.put(`/farmers/${farmer.id}`, payload);
      if (res.data.success) {
        setShowEditModal(false);
        setSaveSuccessMsg('Farmer profile and fuel requirements updated successfully! / የአርሶ አደሩ መረጃ እና የነዳጅ ፍላጎት በትክክል ተሻሽሏል');
        setTimeout(() => setSaveSuccessMsg(null), 6000);
        await fetchFarmer();
      }
    } catch (err: any) {
      const backendMsg = err.response?.data?.message || 'Failed to update farmer profile';
      const backendField = err.response?.data?.field;
      if (backendField) {
        setEditErrors({ [backendField]: backendMsg });
      } else {
        setEditErrors({ general: backendMsg });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!farmer || !e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const allowed = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowed.includes(file.type)) {
      setPhotoError('Invalid format. Only JPG and PNG allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Photo exceeds 5MB limit.');
      return;
    }

    setPhotoUploading(true);
    setPhotoError(null);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await api.post(`/farmers/${farmer.id}/photo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data.success) {
        fetchFarmer();
      }
    } catch (err: any) {
      setPhotoError(err.response?.data?.message || 'Failed to upload photo');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handlePrint = async () => {
    if (!farmer) return;
    try {
      await api.post(`/farmers/${farmer.id}/cards/log-print`, {
        printType: cardSide === 'both' ? 'SINGLE_BOTH' : cardSide === 'front' ? 'SINGLE_FRONT' : 'SINGLE_BACK',
      });
    } catch (err) {
      console.warn('Print audit log failed', err);
    }
    printFarmerCardDocument(farmer, cardSide);
  };

  const handleEligibilityChange = async (
    nextStatus: 'ELIGIBLE' | 'UNDER_REVIEW' | 'SUSPENDED' | 'INELIGIBLE',
  ) => {
    if (!farmer || nextStatus === farmer.eligibilityStatus) return;
    let reason: string | null = null;
    if (nextStatus === 'SUSPENDED' || nextStatus === 'INELIGIBLE') {
      reason = prompt(
        `Enter reason for ${nextStatus.toLowerCase()}:`,
        nextStatus === 'SUSPENDED' ? 'Land tenure audit inquiry' : 'Eligibility review',
      );
      if (reason === null) return;
    }

    setActionLoading(true);
    try {
      await api.put(`/farmers/${farmer.id}`, {
        fullName: farmer.fullName,
        phone: farmer.phone,
        kebeleId: farmer.kebeleId,
        eligibilityStatus: nextStatus,
        isActive: nextStatus === 'ELIGIBLE' || nextStatus === 'UNDER_REVIEW',
        suspensionReason: reason,
      });
      await fetchFarmer();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update eligibility status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCardStatusChange = async (status: 'ACTIVE' | 'LOST' | 'DEACTIVATED') => {
    if (!farmer) return;
    setActionLoading(true);
    try {
      await api.patch(`/farmers/${farmer.id}/cards/status`, {
        status,
        cardId: activeCard?.id || farmer.cards?.[0]?.id,
      });
      await fetchFarmer();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update card status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleIssueCard = async () => {
    if (!farmer) return;
    setActionLoading(true);
    try {
      await api.post(`/farmers/${farmer.id}/cards/issue`, { reason: 'Replacement card request' });
      fetchFarmer();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to issue card');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading || !farmer) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-7 h-7 border-2 border-gov-blue border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const activeCard = farmer.cards?.find((c: any) => c.status === 'ACTIVE');
  const availableKebeles = editFormData.subCityId
    ? kebeles.filter((k: any) => k.subCityId === editFormData.subCityId)
    : kebeles;

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {saveSuccessMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle size={16} className="text-emerald-600 shrink-0" />
            <span>{saveSuccessMsg}</span>
          </div>
          <button onClick={() => setSaveSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-900">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <button
          onClick={() => navigate('/farmers')}
          className="flex items-center gap-2 text-xs font-semibold text-gov-muted hover:text-gov-ink transition-colors"
        >
          <ArrowLeft size={16} />
          <span>{t('Back to Farmer Registry')}</span>
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={openEditModal}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 bg-[#12315B] hover:bg-[#0c2240] text-white shadow-2xs"
          >
            <Edit3 size={14} />
            <span>{t('Edit Profile & Quota')}</span>
          </button>

          <select
            aria-label="Farmer Eligibility Status"
            value={farmer.eligibilityStatus}
            disabled={actionLoading}
            onChange={(e) =>
              handleEligibilityChange(
                e.target.value as 'ELIGIBLE' | 'UNDER_REVIEW' | 'SUSPENDED' | 'INELIGIBLE',
              )
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
              farmer.eligibilityStatus === 'ELIGIBLE'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : farmer.eligibilityStatus === 'UNDER_REVIEW'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            <option value="ELIGIBLE">{t('Eligible')}</option>
            <option value="UNDER_REVIEW">{t('Under Review')}</option>
            <option value="SUSPENDED">{t('Suspended')}</option>
            <option value="INELIGIBLE">{t('Ineligible')}</option>
          </select>

          <button
            onClick={handlePrint}
            className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Printer size={14} className="text-gov-muted" />
            <span>{t('Print Card / Dossier')}</span>
          </button>
        </div>
      </div>

      {/* Farmer Profile Hero Card */}
      <div className="bg-white border border-gov-line rounded-[18px] p-4 sm:p-6 shadow-sm grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-6 items-start">
        <div className="flex flex-col sm:flex-row gap-5 items-start">
          {/* Photo & Upload Box */}
          <div className="flex flex-col items-center shrink-0">
            <div className="w-24 h-30 bg-slate-100 border-2 border-slate-200 rounded-xl overflow-hidden shadow-xs flex items-center justify-center relative">
              {farmer.photoUrl ? (
                <img
                  src={getAssetUrl(farmer.photoUrl)}
                  alt={farmer.fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center p-2 text-center text-slate-400">
                  <User size={30} className="mb-1" />
                  <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-1 py-0.5 rounded leading-none border border-amber-300">
                    {t('PHOTO MISSING')}
                  </span>
                </div>
              )}
            </div>

            <label className="mt-2 text-[10px] font-semibold text-gov-blue hover:underline cursor-pointer flex items-center gap-1">
              <Camera size={12} />
              <span>{photoUploading ? t('Uploading...') : farmer.photoUrl ? t('Replace Photo') : t('Upload Photo')}</span>
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png"
                onChange={handlePhotoUpload}
                disabled={photoUploading}
                className="hidden"
              />
            </label>
            {photoError && <span className="text-[9px] text-red-600 mt-0.5">{photoError}</span>}
          </div>

          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2 flex-wrap">
              <span className="text-xs font-mono font-bold bg-gov-softBlue text-gov-blue px-2.5 py-1 rounded-md">
                {farmer.farmerCode}
              </span>
              <StatusBadge status={farmer.eligibilityStatus} />
              <StatusBadge status={activeCard?.status || 'NO_CARD'} label={activeCard ? t('Card Active') : t('No Card')} />
            </div>

            <h2 className="text-2xl font-bold text-gov-ink mb-1">{farmer.fullName}</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gov-muted mt-3">
              <div className="flex items-center gap-2">
                <Phone size={14} className="text-gov-muted shrink-0" />
                <span className="font-semibold text-gov-ink">{farmer.phone}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin size={14} className="text-gov-muted shrink-0" />
                <span>
                  {farmer.kebele?.name}, {farmer.subCity?.name || farmer.kebele?.subCity?.name || farmer.kebele?.location?.name || 'ባሕር ዳር'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-gov-ink">{t('Gender')}:</span> {farmer.gender || 'ወንድ'}
              </div>
              <div>
                <span className="font-semibold text-gov-ink">{t('National / Kebele ID')}:</span>{' '}
                <span className="font-mono">{farmer.nationalId || t('N/A')}</span>
              </div>

              {/* Farm Size */}
              <div>
                <span className="font-semibold text-gov-ink">{t('Farm Size')}:</span>{' '}
                <span className="font-bold text-gov-ink bg-slate-100 px-2 py-0.5 rounded">
                  {farmer.irrigationProfile?.landSizeHectares || '—'} {t('Hectares')}
                </span>
              </div>

              {/* Fuel Requirement */}
              <div className="col-span-1 sm:col-span-2">
                <span className="font-semibold text-gov-ink block sm:inline mr-2">{t('Monthly Fuel Requirement')}:</span>
                {farmer.irrigationProfile?.pumpFuelType === 'Both' || (farmer as any).pumpFuelType === 'Both' ? (
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-md">
                    <span>ሁለቱም — Both:</span>
                    <span>ናፍጣ {farmer.declaredDieselLiters || farmer.irrigationProfile?.declaredDieselLiters || 0}L</span>
                    <span>+</span>
                    <span>ቤንዚል {farmer.declaredBenzeneLiters || farmer.irrigationProfile?.declaredBenzeneLiters || 0}L</span>
                    <span className="text-purple-900 border-l border-purple-300 pl-1.5">
                      (ድምር {farmer.declaredFuelLiters || farmer.irrigationProfile?.declaredFuelLiters || 0}L)
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-gov-blue bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md">
                    <span>
                      {farmer.irrigationProfile?.pumpFuelType === 'Benzene' ? 'ቤንዚል (Benzene)' : 'ናፍጣ (Diesel)'}:
                    </span>
                    <span>{farmer.declaredFuelLiters || farmer.irrigationProfile?.declaredFuelLiters || '—'} Liters</span>
                  </span>
                )}
              </div>

              <div>
                <span className="font-semibold text-gov-ink">{t('Registered')}:</span>{' '}
                {formatEthiopianDate(farmer.createdAt, false, language)}
              </div>
            </div>

            {farmer.suspensionReason && (
              <div className="mt-3 p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
                <b>{t('Suspension Reason')}:</b> {farmer.suspensionReason}
              </div>
            )}
          </div>
        </div>

        {/* Printable Official ID Card Preview Box */}
        <div className="bg-slate-50/70 border border-gov-line rounded-xl p-4 flex flex-col items-center shadow-xs">
          <div className="w-full flex items-center justify-between pb-2 mb-2 border-b border-gray-200 text-xs">
            <span className="font-bold text-gov-ink">{t('Official Wallet-Size ID Card')}</span>
            <div className="inline-flex rounded-lg border border-gray-300 p-0.5 bg-white text-[11px]">
              <button
                type="button"
                onClick={() => setCardSide('front')}
                className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                  cardSide === 'front' ? 'bg-[#12315B] text-white' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t('Front')}
              </button>
              <button
                type="button"
                onClick={() => setCardSide('back')}
                className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                  cardSide === 'back' ? 'bg-[#12315B] text-white' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t('Back')}
              </button>
              <button
                type="button"
                onClick={() => setCardSide('both')}
                className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                  cardSide === 'both' ? 'bg-[#12315B] text-white' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t('Both')}
              </button>
            </div>
          </div>

          {/* Card DOM target for browser printing and test selectors */}
          <div id="printable-card" className="p-1 flex items-center justify-center">
            <FarmerDigitalIdCard
              farmer={farmer}
              card={activeCard}
              qrDataUrl={qrDataUrl}
              side={cardSide}
              mode="preview"
            />
          </div>

          <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-3 mt-1 border-t border-gray-200 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleIssueCard}
                disabled={actionLoading}
                className="text-[11px] text-gov-blue hover:underline font-semibold disabled:opacity-50"
              >
                {t('Official Re-issue Card')} ↻
              </button>
              {farmer.cards && farmer.cards.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => handleCardStatusChange('LOST')}
                    disabled={actionLoading}
                    className="rounded border border-amber-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                  >
                    {t('Mark Lost')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCardStatusChange(activeCard ? 'DEACTIVATED' : 'ACTIVE')
                    }
                    disabled={actionLoading}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {activeCard ? t('Deactivate') : t('Activate Card')}
                  </button>
                </>
              )}
            </div>
            <button
              onClick={handlePrint}
              className="px-3 py-1 bg-[#12315B] hover:bg-[#0d2444] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs"
            >
              <Printer size={13} />
              <span>{t('Print This Card')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Grid: Irrigation Profile & Allocations Record */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Irrigation Profile */}
        <div className="bg-white border border-gov-line rounded-[13px] p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-gov-line pb-2">
            <h3 className="text-sm font-bold text-gov-ink flex items-center gap-2">
              <Flame size={16} className="text-gov-blue" />
              <span>{t('Irrigation & Pump Profile')}</span>
            </h3>
            <button
              onClick={openEditModal}
              className="text-xs font-semibold text-gov-blue hover:text-blue-800 flex items-center gap-1"
            >
              <Edit3 size={13} />
              <span>{t('Edit Details')}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-gov-muted block">{t('Farm Land Size')}:</span>
              <b className="text-gov-ink text-sm">{farmer.irrigationProfile?.landSizeHectares} ሄክታር (Hectares)</b>
            </div>
            <div>
              <span className="text-gov-muted block">{t('Water Source')}:</span>
              <b className="text-gov-ink">{farmer.irrigationProfile?.waterSource}</b>
              {farmer.irrigationProfile?.waterSourceDetail && (
                <span className="text-[10px] text-gov-muted block">({farmer.irrigationProfile.waterSourceDetail})</span>
              )}
            </div>
            <div>
              <span className="text-gov-muted block">{t('Pump Fuel Type')}:</span>
              <b className="text-gov-ink">
                {farmer.irrigationProfile?.pumpFuelType === 'Both'
                  ? `ሁለቱም — Both`
                  : farmer.irrigationProfile?.pumpFuelType === 'Benzene'
                  ? 'ቤንዚል (Benzene)'
                  : 'ናፍጣ (Diesel)'}
              </b>
            </div>
            <div>
              <span className="text-gov-muted block">{t('Declared Monthly Requirement')}:</span>
              <b className="font-mono text-gov-blue">
                {farmer.irrigationProfile?.pumpFuelType === 'Both' ? (
                  <span>
                    ናፍጣ: {farmer.declaredDieselLiters || farmer.irrigationProfile?.declaredDieselLiters || '—'}L | ቤንዚል: {farmer.declaredBenzeneLiters || farmer.irrigationProfile?.declaredBenzeneLiters || '—'}L
                  </span>
                ) : (
                  <span>{farmer.declaredFuelLiters || farmer.irrigationProfile?.declaredFuelLiters || '—'} Liters</span>
                )}
              </b>
            </div>
            <div>
              <span className="text-gov-muted block">{t('Horsepower / Model')}:</span>
              <b className="text-gov-ink">
                {farmer.irrigationProfile?.pumpHorsepower || 'Standard'} (
                {farmer.irrigationProfile?.pumpModel || 'Universal'})
              </b>
            </div>
            <div>
              <span className="text-gov-muted block">{t('Irrigation Season')}:</span>
              <b className="text-gov-ink">{farmer.irrigationProfile?.irrigationSeason || 'Bega / Dry Season 2026'}</b>
            </div>
            <div className="col-span-2">
              <span className="text-gov-muted block">{t('Primary Irrigated Crops')}:</span>
              <b className="text-gov-ink">{farmer.irrigationProfile?.primaryCrops || 'Vegetables / አትክልት'}</b>
            </div>
          </div>
        </div>

        {/* Allocation History */}
        <div className="bg-white border border-gov-line rounded-[13px] p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-gov-line pb-2">
            <h3 className="text-sm font-bold text-gov-ink flex items-center gap-2">
              <Layers size={16} className="text-gov-blue" />
              <span>{t('Monthly Fuel Allocations')}</span>
            </h3>
            <span className="text-[11px] text-gov-muted">Requests workflow under /requests</span>
          </div>

          <div className="space-y-2 max-h-[220px] overflow-y-auto">
            {farmer.allocations?.map((alloc: any) => (
              <div
                key={alloc.id}
                className="p-3 border border-gov-line rounded-lg bg-gray-50/50 flex justify-between items-center text-xs"
              >
                <div>
                  <div className="font-semibold text-gov-ink">
                    {formatPeriod(alloc.month, alloc.year, language)} · {alloc.fuelType?.name}
                  </div>
                  <div className="text-[11px] text-gov-muted">
                    {t('Allocated')}: {alloc.allocatedLiters} L | {t('Used')}: {alloc.usedLiters} L
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-gov-blue">{alloc.remainingLiters} L</div>
                  <div className="text-[10px] text-gov-muted">{t('Remaining')}</div>
                </div>
              </div>
            ))}
            {(!farmer.allocations || farmer.allocations.length === 0) && (
              <div className="text-center py-6 text-gov-muted">
                <p className="text-xs">{t('No active monthly fuel quota records yet.')}</p>
                <p className="text-[11px] mt-1 text-slate-400">
                  Monthly quotas are generated when Agriculture submits the consolidated monthly request to Trade Office.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Farmer Profile & Fuel Requirement Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-gray-200 max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in duration-200">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-gray-200 flex items-center justify-between bg-slate-50/80">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-gov-ink flex items-center gap-2">
                  <Edit3 size={18} className="text-gov-blue" />
                  <span className="break-words">Edit Farmer Profile & Fuel Requirement</span>
                </h3>
                <p className="text-xs text-gov-muted mt-0.5 break-words">
                  {farmer.farmerCode} · {farmer.fullName} — Update farm size, fuel quota & profile
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="p-1.5 shrink-0 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body / Form */}
            <form onSubmit={handleSaveProfile} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {editErrors.general && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg flex items-center gap-2">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>{editErrors.general}</span>
                </div>
              )}

              {/* SECTION 1: Farm Size & Fuel Requirements */}
              <div className="p-4 rounded-xl border border-blue-100 bg-blue-50/30 space-y-4">
                <div className="flex items-center gap-2 text-gov-ink font-bold text-xs uppercase tracking-wider">
                  <Fuel size={15} className="text-gov-blue" />
                  <span>1. Farm Land Size & Fuel Requirements (የማሳ ስፋት እና የነዳጅ ፍላጎት)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Farm Size */}
                  <div>
                    <label className="block text-xs font-semibold text-gov-ink mb-1">
                      Farm Size (የማሳ ስፋት በሄክታር) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.05"
                        min="0.05"
                        value={editFormData.landSizeHectares}
                        onChange={(e) =>
                          setEditFormData({ ...editFormData, landSizeHectares: e.target.value })
                        }
                        className={`w-full px-3 py-2 border rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-gov-blue ${
                          editErrors.landSizeHectares ? 'border-red-400 bg-red-50/30' : 'border-gray-300 bg-white'
                        }`}
                        placeholder="e.g. 2.5"
                      />
                      <span className="absolute right-3 top-2 text-[11px] font-semibold text-gov-muted">
                        Hectares (ሄክታር)
                      </span>
                    </div>
                    {editErrors.landSizeHectares && (
                      <p className="text-[11px] text-red-600 mt-1">{editErrors.landSizeHectares}</p>
                    )}
                  </div>

                  {/* Fuel Type Selection */}
                  <div>
                    <label className="block text-xs font-semibold text-gov-ink mb-1">
                      Fuel Type (የነዳጅ አይነት) <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-gray-100 rounded-lg text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setEditFormData({ ...editFormData, pumpFuelType: 'Diesel' })}
                        className={`py-1.5 px-2 rounded-md transition-all text-center ${
                          editFormData.pumpFuelType === 'Diesel'
                            ? 'bg-gov-blue text-white shadow-2xs font-bold'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        ናፍጣ (Diesel)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditFormData({ ...editFormData, pumpFuelType: 'Benzene' })}
                        className={`py-1.5 px-2 rounded-md transition-all text-center ${
                          editFormData.pumpFuelType === 'Benzene'
                            ? 'bg-gov-blue text-white shadow-2xs font-bold'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        ቤንዚል (Benzene)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditFormData({ ...editFormData, pumpFuelType: 'Both' })}
                        className={`py-1.5 px-2 rounded-md transition-all text-center ${
                          editFormData.pumpFuelType === 'Both'
                            ? 'bg-purple-700 text-white shadow-2xs font-bold'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        ሁለቱም (Both)
                      </button>
                    </div>
                  </div>
                </div>

                {/* Conditional Fuel Quantity Inputs */}
                {editFormData.pumpFuelType === 'Both' ? (
                  <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-purple-900">
                        Dual Fuel Breakdown (ሁለቱም - ናፍጣ እና ቤንዚል)
                      </span>
                      <span className="text-xs font-bold text-purple-700">
                        ድምር: {(Number(editFormData.declaredDieselLiters) || 0) + (Number(editFormData.declaredBenzeneLiters) || 0)} L
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-purple-950 mb-1">
                          Required Diesel (የሚያስፈልግ ናፍጣ በሌትር) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={editFormData.declaredDieselLiters}
                            onChange={(e) =>
                              setEditFormData({ ...editFormData, declaredDieselLiters: e.target.value })
                            }
                            className={`w-full px-3 py-1.5 border rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-600 ${
                              editErrors.declaredDieselLiters ? 'border-red-400 bg-red-50' : 'border-purple-300 bg-white'
                            }`}
                            placeholder="e.g. 120"
                          />
                          <span className="absolute right-3 top-1.5 text-[11px] font-semibold text-purple-600">Liters</span>
                        </div>
                        {editErrors.declaredDieselLiters && (
                          <p className="text-[10px] text-red-600 mt-0.5">{editErrors.declaredDieselLiters}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-purple-950 mb-1">
                          Required Benzene (የሚያስፈልግ ቤንዚል በሌትር) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={editFormData.declaredBenzeneLiters}
                            onChange={(e) =>
                              setEditFormData({ ...editFormData, declaredBenzeneLiters: e.target.value })
                            }
                            className={`w-full px-3 py-1.5 border rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-600 ${
                              editErrors.declaredBenzeneLiters ? 'border-red-400 bg-red-50' : 'border-purple-300 bg-white'
                            }`}
                            placeholder="e.g. 60"
                          />
                          <span className="absolute right-3 top-1.5 text-[11px] font-semibold text-purple-600">Liters</span>
                        </div>
                        {editErrors.declaredBenzeneLiters && (
                          <p className="text-[10px] text-red-600 mt-0.5">{editErrors.declaredBenzeneLiters}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-gov-ink mb-1">
                      Required Fuel Quantity (የሚያስፈልግ ነዳጅ በሌትር) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={editFormData.declaredFuelLiters}
                        onChange={(e) =>
                          setEditFormData({ ...editFormData, declaredFuelLiters: e.target.value })
                        }
                        className={`w-full px-3 py-2 border rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-gov-blue ${
                          editErrors.declaredFuelLiters ? 'border-red-400 bg-red-50/30' : 'border-gray-300 bg-white'
                        }`}
                        placeholder={editFormData.pumpFuelType === 'Benzene' ? 'e.g. 80' : 'e.g. 100'}
                      />
                      <span className="absolute right-3 top-2 text-[11px] font-semibold text-gov-muted">
                        Liters ({editFormData.pumpFuelType === 'Benzene' ? 'ቤንዚል' : 'ናፍጣ'})
                      </span>
                    </div>
                    {editErrors.declaredFuelLiters && (
                      <p className="text-[11px] text-red-600 mt-1">{editErrors.declaredFuelLiters}</p>
                    )}
                  </div>
                )}

                {/* Additional Irrigation Details */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-gov-ink mb-1">Water Source (የውሃ ምንጭ)</label>
                    <select
                      value={editFormData.waterSource}
                      onChange={(e) => setEditFormData({ ...editFormData, waterSource: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-gov-blue bg-white"
                    >
                      <option value="LAKE_TANA">Lake Tana (ጣና ሐይቅ)</option>
                      <option value="BLUE_NILE">Abay River / Blue Nile (ዓባይ ወንዝ)</option>
                      <option value="BOREHOLE">Borehole / Deep Well (የከርሰ ምድር ውሃ)</option>
                      <option value="RIVER_DIVERSION">River Diversion (ወንዝ ጠለፋ)</option>
                      <option value="OTHER">Other (ሌላ)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gov-ink mb-1">Pump HP / Model</label>
                    <input
                      type="text"
                      value={editFormData.pumpHorsepower}
                      onChange={(e) => setEditFormData({ ...editFormData, pumpHorsepower: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-gov-blue bg-white"
                      placeholder="e.g. 12 HP, Changfa"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gov-ink mb-1">Primary Crops (ሰብሎች)</label>
                    <input
                      type="text"
                      value={editFormData.primaryCrops}
                      onChange={(e) => setEditFormData({ ...editFormData, primaryCrops: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-gov-blue bg-white"
                      placeholder="e.g. Onion, Tomato, Potato"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 2: Personal & Administrative Details */}
              <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-4">
                <div className="flex items-center gap-2 text-gov-ink font-bold text-xs uppercase tracking-wider">
                  <User size={15} className="text-gov-blue" />
                  <span>2. Personal & Administrative Information (የግል እና አስተዳደራዊ መረጃ)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div>
                    <label className="block text-xs font-semibold text-gov-ink mb-1">
                      Full Name (የአርሶ አደር ሙሉ ስም) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={editFormData.fullName}
                      onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                      className={`w-full px-3 py-2 border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-gov-blue ${
                        editErrors.fullName ? 'border-red-400 bg-red-50/30' : 'border-gray-300 bg-white'
                      }`}
                      placeholder="e.g. አየለ በቀለ / Ayele Bekele"
                    />
                    {editErrors.fullName && (
                      <p className="text-[11px] text-red-600 mt-1">{editErrors.fullName}</p>
                    )}
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="block text-xs font-semibold text-gov-ink mb-1">
                      Phone Number (ስልክ ቁጥር) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={editFormData.phone}
                      onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-gov-blue ${
                        editErrors.phone ? 'border-red-400 bg-red-50/30' : 'border-gray-300 bg-white'
                      }`}
                      placeholder="0911223344 or +251911223344"
                    />
                    {editErrors.phone && (
                      <p className="text-[11px] text-red-600 mt-1">{editErrors.phone}</p>
                    )}
                  </div>

                  {/* National ID */}
                  <div>
                    <label className="block text-xs font-semibold text-gov-ink mb-1">
                      National / Kebele ID (ብሔራዊ / የቀበሌ መታወቂያ)
                    </label>
                    <input
                      type="text"
                      value={editFormData.nationalId}
                      onChange={(e) => setEditFormData({ ...editFormData, nationalId: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-gov-blue bg-white"
                      placeholder="e.g. ETH-BD-2026-9901"
                    />
                    {editErrors.nationalId && (
                      <p className="text-[11px] text-red-600 mt-1">{editErrors.nationalId}</p>
                    )}
                  </div>

                  {/* Gender */}
                  <div>
                    <label className="block text-xs font-semibold text-gov-ink mb-1">Gender (ጾታ)</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEditFormData({ ...editFormData, gender: 'ወንድ' })}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                          editFormData.gender === 'ወንድ'
                            ? 'bg-gov-softBlue text-gov-blue border-gov-blue font-bold'
                            : 'bg-white border-gray-300 text-gray-700'
                        }`}
                      >
                        ወንድ (Male)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditFormData({ ...editFormData, gender: 'ሴት' })}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                          editFormData.gender === 'ሴት'
                            ? 'bg-gov-softBlue text-gov-blue border-gov-blue font-bold'
                            : 'bg-white border-gray-300 text-gray-700'
                        }`}
                      >
                        ሴት (Female)
                      </button>
                    </div>
                  </div>

                  {/* Sub-City */}
                  <div>
                    <label className="block text-xs font-semibold text-gov-ink mb-1">
                      Sub-City (ክፍለ ከተማ)
                    </label>
                    <select
                      value={editFormData.subCityId}
                      onChange={(e) => {
                        const newScId = e.target.value;
                        const validKb = kebeles.find((k: any) => k.subCityId === newScId);
                        setEditFormData({
                          ...editFormData,
                          subCityId: newScId,
                          kebeleId: validKb ? validKb.id : '',
                        });
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-gov-blue bg-white"
                    >
                      <option value="">Select Sub-City...</option>
                      {subCities.map((sc: any) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.name} {sc.nameAmharic ? `(${sc.nameAmharic})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Kebele */}
                  <div>
                    <label className="block text-xs font-semibold text-gov-ink mb-1">
                      Kebele (ቀበሌ)
                    </label>
                    <select
                      value={editFormData.kebeleId}
                      onChange={(e) => setEditFormData({ ...editFormData, kebeleId: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-gov-blue bg-white"
                    >
                      <option value="">Select Kebele...</option>
                      {availableKebeles.map((kb: any) => (
                        <option key={kb.id} value={kb.id}>
                          {kb.name} {kb.code ? `(${kb.code})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  disabled={savingProfile}
                  className="w-full sm:w-auto px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-100 transition-colors"
                >
                  Cancel / ሰርዝ
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full sm:w-auto px-5 py-2 bg-[#12315B] hover:bg-[#0c2240] text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
                >
                  {savingProfile ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Save size={14} />
                      <span>Save Changes / መረጃውን መዝግብ</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default FarmerDetailPage;
