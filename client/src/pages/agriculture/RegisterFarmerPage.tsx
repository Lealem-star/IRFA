import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Fuel,
  MapPin,
  User,
  UserPlus,
} from 'lucide-react';
import api from '../../services/api';
import { Kebele, SubCity } from '../../types';
import { CropSelector } from '../../components/farmers/CropSelector';
import { useLanguage } from '../../context/LanguageContext';

const STEPS = [
  { id: 1, titleEn: 'Personal & Photo', titleAm: 'የግል መረጃ እና ፎቶ', icon: User },
  { id: 2, titleEn: 'Location & Crops', titleAm: 'አድራሻ እና ሰብል', icon: MapPin },
  { id: 3, titleEn: 'Fuel Quota & Review', titleAm: 'ነዳጅ እና ማረጋገጫ', icon: Fuel },
] as const;

export const RegisterFarmerPage: React.FC = () => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [subCities, setSubCities] = useState<SubCity[]>([]);
  const [kebeles, setKebeles] = useState<Kebele[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    fullName: '',
    gender: '',
    phone: '',
    nationalId: '',
    subCityId: '',
    kebeleId: '',
    landSizeHectares: '',
    primaryCrops: '',
    pumpFuelType: 'Diesel' as 'Diesel' | 'Benzene' | 'Both',
    declaredFuelLiters: '',
    declaredDieselLiters: '',
    declaredBenzeneLiters: '',
  });

  useEffect(() => {
    const loadMeta = async () => {
      try {
        const [scRes, kbRes] = await Promise.all([
          api.get('/meta/sub-cities'),
          api.get('/meta/kebeles'),
        ]);
        if (scRes.data.success) setSubCities(scRes.data.subCities);
        if (kbRes.data.success) setKebeles(kbRes.data.kebeles);
      } catch (err) {
        console.warn('Failed to load sub-cities and kebeles', err);
      }
    };
    loadMeta();
  }, []);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setPhotoFile(null);
      setPhotoPreview(null);
      return;
    }
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      setPhotoError('Invalid file format. Please upload a JPG or PNG image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('File size exceeds 5MB limit. Please select a smaller photo.');
      return;
    }
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const validateStep = (targetStep: 1 | 2 | 3): string | null => {
    if (targetStep === 1) {
      if (!formData.fullName.trim() || formData.fullName.trim().length < 2) {
        return 'Full Name is required (min 2 characters) / ሙሉ ስም ማስገባት ግዴታ ነው';
      }
      if (!formData.gender) {
        return 'Gender is required / ጾታ መምረጥ ግዴታ ነው';
      }
      if (!formData.phone.trim() || formData.phone.trim().length < 9) {
        return 'Valid phone number is required / ትክክለኛ ስልክ ቁጥር ማስገባት ግዴታ ነው';
      }
    }
    if (targetStep === 2) {
      if (!formData.subCityId) {
        return 'Sub-City selection is required / ክፍለ ከተማ መምረጥ ግዴታ ነው';
      }
      if (!formData.kebeleId) {
        return 'Kebele selection is required / ቀበሌ መምረጥ ግዴታ ነው';
      }
      const landSize = parseFloat(formData.landSizeHectares);
      if (isNaN(landSize) || landSize <= 0) {
        return 'Farm size must be greater than 0 / የማሳ ስፋት ከ 0 በላይ መሆን አለበት';
      }
      if (!formData.primaryCrops.trim()) {
        return 'Please select at least one crop type / ቢያንስ አንድ የሰብል አይነት ይምረጡ';
      }
    }
    if (targetStep === 3) {
      if (!formData.pumpFuelType) {
        return 'Fuel type is required / የነዳጅ አይነት መምረጥ ግዴታ ነው';
      }
      if (formData.pumpFuelType === 'Both') {
        const dL = parseFloat(formData.declaredDieselLiters);
        const bL = parseFloat(formData.declaredBenzeneLiters);
        if (isNaN(dL) || dL <= 0) {
          return 'Required Diesel quantity must be greater than 0 / የሚያስፈልግ ናፍጣ መጠን ከ 0 በላይ መሆን አለበት';
        }
        if (isNaN(bL) || bL <= 0) {
          return 'Required Benzene quantity must be greater than 0 / የሚያስፈልግ ቤንዚል መጠን ከ 0 በላይ መሆን አለበት';
        }
      } else {
        const qL = parseFloat(formData.declaredFuelLiters);
        if (isNaN(qL) || qL <= 0) {
          return 'Required fuel quantity must be greater than 0 / የሚያስፈልግ ነዳጅ መጠን ከ 0 በላይ መሆን አለበት';
        }
      }
    }
    return null;
  };

  const handleNext = () => {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateStep(3);
    if (err) {
      setError(err);
      return;
    }

    setError(null);
    setSubmitting(true);

    const landSize = parseFloat(formData.landSizeHectares);
    let totalLiters = 0;
    let dieselLiters: number | undefined;
    let benzeneLiters: number | undefined;

    if (formData.pumpFuelType === 'Both') {
      dieselLiters = parseFloat(formData.declaredDieselLiters);
      benzeneLiters = parseFloat(formData.declaredBenzeneLiters);
      totalLiters = dieselLiters + benzeneLiters;
    } else {
      totalLiters = parseFloat(formData.declaredFuelLiters);
      if (formData.pumpFuelType === 'Diesel') dieselLiters = totalLiters;
      if (formData.pumpFuelType === 'Benzene') benzeneLiters = totalLiters;
    }

    try {
      let res;
      if (photoFile) {
        const payload = new FormData();
        payload.append('fullName', formData.fullName.trim());
        payload.append('gender', formData.gender);
        payload.append('subCityId', formData.subCityId);
        payload.append('kebeleId', formData.kebeleId);
        payload.append('landSizeHectares', String(landSize));
        payload.append('primaryCrops', formData.primaryCrops.trim());
        payload.append('pumpFuelType', formData.pumpFuelType);
        payload.append('declaredFuelLiters', String(totalLiters));
        if (dieselLiters !== undefined) payload.append('declaredDieselLiters', String(dieselLiters));
        if (benzeneLiters !== undefined) payload.append('declaredBenzeneLiters', String(benzeneLiters));
        payload.append('phone', formData.phone.trim());
        if (formData.nationalId.trim()) payload.append('nationalId', formData.nationalId.trim().toUpperCase());
        payload.append('photo', photoFile);

        res = await api.post('/farmers', payload, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        res = await api.post('/farmers', {
          fullName: formData.fullName.trim(),
          gender: formData.gender,
          subCityId: formData.subCityId,
          kebeleId: formData.kebeleId,
          landSizeHectares: landSize,
          primaryCrops: formData.primaryCrops.trim(),
          pumpFuelType: formData.pumpFuelType,
          declaredFuelLiters: totalLiters,
          declaredDieselLiters: dieselLiters,
          declaredBenzeneLiters: benzeneLiters,
          phone: formData.phone.trim(),
          nationalId: formData.nationalId.trim() ? formData.nationalId.trim().toUpperCase() : undefined,
        });
      }

      if (res.data.success) {
        const createdId = res.data.farmer?.id;
        navigate(createdId ? `/farmers/${createdId}` : '/farmers');
      }
    } catch (submitErr: any) {
      setError(
        submitErr.response?.data?.message ||
          'Failed to register farmer. Please verify all inputs and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const filteredKebeles = kebeles.filter((k) => k.subCityId === formData.subCityId);
  const selectedSubCityName = subCities.find((s) => s.id === formData.subCityId)?.name || '—';
  const selectedKebeleName = kebeles.find((k) => k.id === formData.kebeleId)?.name || '—';

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => navigate('/farmers')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-blue hover:underline mb-1"
          >
            <ArrowLeft size={14} />
            <span>{t('Back to Farmer Registry')}</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gov-ink flex items-center gap-2">
            <UserPlus size={22} className="text-gov-blue" />
            <span>{t('Register Irrigation Farmer')}</span>
          </h1>
          <p className="text-xs text-gov-muted mt-0.5">
            {t('Complete the 3 steps below to register a farmer and automatically issue their digital fuel QR card.')}
          </p>
        </div>
      </div>

      {/* Stepper Bar */}
      <div className="bg-white border border-gov-line rounded-xl p-3 sm:p-4 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const isActive = step === s.id;
            const isCompleted = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < step) {
                    setError(null);
                    setStep(s.id);
                  }
                }}
                className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                  isActive
                    ? 'border-gov-blue bg-blue-50/70 shadow-2xs'
                    : isCompleted
                    ? 'border-emerald-200 bg-emerald-50/60 cursor-pointer'
                    : 'border-slate-200 bg-slate-50/60 opacity-70 cursor-default'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                    isActive
                      ? 'bg-gov-blue text-white'
                      : isCompleted
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isCompleted ? <Check size={14} /> : <Icon size={14} />}
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t('Step')} {s.id}
                  </div>
                  <div className="text-xs font-bold text-slate-900 truncate">{language === 'am' ? s.titleAm : s.titleEn}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* Step Content Form */}
      <form onSubmit={handleSubmit} className="bg-white border border-gov-line rounded-2xl p-4 sm:p-6 shadow-2xs space-y-5">
        {/* STEP 1: PERSONAL & PHOTO */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-2">
              <h2 className="text-sm font-bold text-gov-ink">{t('Step 1: Personal Details & Portrait Photo')}</h2>
              <p className="text-[11px] text-slate-500">{t('Farmer personal details and identification photo')}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-5 items-start">
              {/* Photo Upload Box */}
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
                <div className="w-28 h-32 rounded-lg border border-slate-200 bg-white overflow-hidden flex items-center justify-center">
                  {photoPreview ? (
                    <img src={photoPreview} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <User size={36} className="text-slate-300" />
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-gov-blue/30 bg-white px-3 py-1.5 text-xs font-semibold text-gov-blue hover:bg-blue-50 cursor-pointer">
                  <Camera size={13} />
                  <span>{photoPreview ? t('Change Photo') : t('Upload Photo')}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    className="hidden"
                    onChange={handlePhotoSelect}
                  />
                </label>
                <span className="text-[10px] text-slate-400 text-center">JPG / PNG · Max 5 MB</span>
                {photoError && <span className="text-[10px] text-red-600 text-center">{photoError}</span>}
              </div>

              {/* Personal Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    {t('Full Name')} *
                  </label>
                  <input
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    placeholder="e.g., Abebe Kebede Alemu"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:border-gov-blue focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    {t('Gender')} *
                  </label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:border-gov-blue focus:outline-none"
                  >
                    <option value=""> {t('Select Gender')}</option>
                    <option value="ወንድ">ወንድ (Male)</option>
                    <option value="ሴት">ሴት (Female)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    {t('Phone Number')} *
                  </label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="0911223344"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:border-gov-blue focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    {t('National ID / Fayda FIN (Optional)')}
                  </label>
                  <input
                    type="text"
                    value={formData.nationalId}
                    onChange={(e) => setFormData({ ...formData, nationalId: e.target.value })}
                    placeholder="Optional 12 or 16 digit FIN"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-slate-800 focus:border-gov-blue focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: LOCATION & CROPS */}
        {step === 2 && (
          <div className="space-y-4 text-xs">
            <div className="border-b border-slate-100 pb-2">
              <h2 className="text-sm font-bold text-gov-ink">{t('Step 2: Location & Crop Selection')}</h2>
              <p className="text-[11px] text-slate-500">የአርሶ አደሩ ክፍለ ከተማ፣ ቀበሌ፣ የማሳ ስፋት እና የሰብል አይነት</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  {t('Sub-City')} *
                </label>
                <select
                  value={formData.subCityId}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, subCityId: e.target.value, kebeleId: '' }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:border-gov-blue focus:outline-none"
                >
                  <option value=""> {t('Select Sub-City')}</option>
                  {subCities.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  {t('Kebele')} *
                </label>
                <select
                  value={formData.kebeleId}
                  disabled={!formData.subCityId}
                  onChange={(e) => setFormData({ ...formData, kebeleId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:border-gov-blue focus:outline-none disabled:bg-slate-100"
                >
                  <option value="">
                    {formData.subCityId ? t('Select Kebele') : t('Select Sub-City first')}
                  </option>
                  {filteredKebeles.map((kb) => (
                    <option key={kb.id} value={kb.id}>
                      {kb.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  {t('Farm Size in Hectares')} *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={formData.landSizeHectares}
                  onChange={(e) => setFormData({ ...formData, landSizeHectares: e.target.value })}
                  placeholder="e.g., 1.5"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:border-gov-blue focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block font-semibold text-slate-700">
                {t('Crop Type')} *
              </label>
              <CropSelector
                value={formData.primaryCrops}
                onChange={(nextCrops) => setFormData({ ...formData, primaryCrops: nextCrops })}
              />
            </div>
          </div>
        )}

        {/* STEP 3: FUEL QUOTA & REVIEW */}
        {step === 3 && (
          <div className="space-y-5 text-xs">
            <div className="border-b border-slate-100 pb-2">
              <h2 className="text-sm font-bold text-gov-ink">{t('Step 3: Pump Fuel Type, Quota & Review')}</h2>
              <p className="text-[11px] text-slate-500">የውሃ ፓምፕ ነዳጅ አይነት፣ ወርሃዊ ፍላጎት እና የመጨረሻ ማረጋገጫ</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(['Diesel', 'Benzene', 'Both'] as const).map((ft) => {
                const selected = formData.pumpFuelType === ft;
                return (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => setFormData({ ...formData, pumpFuelType: ft })}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-gov-blue bg-blue-50/70 ring-1 ring-gov-blue'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-bold text-slate-900">
                      {ft === 'Diesel'
                        ? 'Diesel (ናፍጣ)'
                        : ft === 'Benzene'
                        ? 'Benzene (ቤንዚል)'
                        : 'Both (ሁለቱም)'}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {ft === 'Both'
                        ? t('Separate Diesel & Benzene monthly quotas')
                        : `${t('Single')} ${ft === 'Diesel' ? t('Diesel') : t('Benzene')} ${t('monthly quota')}`}
                    </div>
                  </button>
                );
              })}
            </div>

            {formData.pumpFuelType === 'Both' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Monthly Diesel Quota (የናፍጣ መጠን በሊትር) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={formData.declaredDieselLiters}
                    onChange={(e) =>
                      setFormData({ ...formData, declaredDieselLiters: e.target.value })
                    }
                    placeholder="e.g., 40"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:border-gov-blue focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Monthly Benzene Quota (የቤንዚል መጠን በሊትር) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={formData.declaredBenzeneLiters}
                    onChange={(e) =>
                      setFormData({ ...formData, declaredBenzeneLiters: e.target.value })
                    }
                    placeholder="e.g., 20"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:border-gov-blue focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="max-w-sm">
                <label className="mb-1 block font-semibold text-slate-700">
                  Monthly Fuel Quota in Liters (ወርሃዊ የነዳጅ መጠን) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={formData.declaredFuelLiters}
                  onChange={(e) =>
                    setFormData({ ...formData, declaredFuelLiters: e.target.value })
                  }
                  placeholder="e.g., 60"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:border-gov-blue focus:outline-none"
                />
              </div>
            )}

            {/* Review Summary */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-600" />
                <span>{t('Registration Summary')}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">{t('Full Name')}</span>
                  <span className="font-bold text-slate-900">{formData.fullName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">{t('Phone / Gender')}</span>
                  <span className="font-semibold text-slate-800">
                    {formData.phone} · {formData.gender}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">{t('Location')}</span>
                  <span className="font-semibold text-slate-800">
                    {selectedSubCityName} / {selectedKebeleName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">{t('Land Size')}</span>
                  <span className="font-semibold text-slate-800">{formData.landSizeHectares} ha</span>
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <span className="text-slate-400 block text-[10px]">{t('Selected Crops')}</span>
                  <span className="font-semibold text-emerald-800 break-words">{formData.primaryCrops}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Wizard Footer Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => {
              setError(null);
              if (step === 1) navigate('/farmers');
              else setStep((prev) => (prev - 1) as 1 | 2 | 3);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft size={14} />
            <span>{step === 1 ? t('Cancel') : t('Previous')}</span>
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gov-blue px-5 py-2 text-xs font-semibold text-white hover:bg-gov-blue/90"
            >
              <span>{t('Next Step')}</span>
              <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <CheckCircle2 size={14} />
              <span>{submitting ? t('Registering...') : t('Complete Registration')}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
