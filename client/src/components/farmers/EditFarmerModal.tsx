import React, { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import api from '../../services/api';
import { CropSelector } from './CropSelector';
import { useLanguage } from '../../context/LanguageContext';

interface EditFarmerModalProps {
  farmerId: string | null;
  onClose: () => void;
  onSaved: () => void;
}

interface SubCityOption {
  id: string;
  name: string;
}

interface KebeleOption {
  id: string;
  name: string;
  subCityId: string;
}

export const EditFarmerModal: React.FC<EditFarmerModalProps> = ({
  farmerId,
  onClose,
  onSaved,
}) => {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subCities, setSubCities] = useState<SubCityOption[]>([]);
  const [kebeles, setKebeles] = useState<KebeleOption[]>([]);

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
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
    if (!farmerId) return;
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [farmerRes, scRes, kbRes] = await Promise.all([
          api.get(`/farmers/${farmerId}`),
          subCities.length ? Promise.resolve(null) : api.get('/meta/sub-cities'),
          kebeles.length ? Promise.resolve(null) : api.get('/meta/kebeles'),
        ]);
        if (!active) return;

        const loadedKebeles: KebeleOption[] = kbRes?.data?.kebeles || kebeles;
        if (scRes?.data?.subCities) setSubCities(scRes.data.subCities);
        if (kbRes?.data?.kebeles) setKebeles(kbRes.data.kebeles);

        const f = farmerRes.data.farmer;
        const profile = f.irrigationProfile;
        const rawFuel = profile?.pumpFuelType || f.pumpFuelType || 'Diesel';
        const normFuel: 'Diesel' | 'Benzene' | 'Both' =
          rawFuel === 'Both' || rawFuel === 'ሁለቱም'
            ? 'Both'
            : rawFuel === 'Benzene' || rawFuel === 'ቤንዚል' || rawFuel === 'ቤንዚን'
            ? 'Benzene'
            : 'Diesel';

        const subCityId =
          f.subCityId ||
          f.kebele?.subCityId ||
          loadedKebeles.find((k) => k.id === f.kebeleId)?.subCityId ||
          '';

        setForm({
          fullName: f.fullName || '',
          phone: f.phone || '',
          subCityId,
          kebeleId: f.kebeleId || '',
          landSizeHectares: profile?.landSizeHectares ? String(profile.landSizeHectares) : '',
          primaryCrops: profile?.primaryCrops || '',
          pumpFuelType: normFuel,
          declaredFuelLiters: f.declaredFuelLiters
            ? String(f.declaredFuelLiters)
            : profile?.declaredFuelLiters
            ? String(profile.declaredFuelLiters)
            : '',
          declaredDieselLiters: f.declaredDieselLiters
            ? String(f.declaredDieselLiters)
            : profile?.declaredDieselLiters
            ? String(profile.declaredDieselLiters)
            : '',
          declaredBenzeneLiters: f.declaredBenzeneLiters
            ? String(f.declaredBenzeneLiters)
            : profile?.declaredBenzeneLiters
            ? String(profile.declaredBenzeneLiters)
            : '',
        });
      } catch (err: any) {
        if (!active) return;
        setError(err.response?.data?.message || 'Could not load farmer details.');
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [farmerId]);

  if (!farmerId) return null;

  const filteredKebeles = form.subCityId
    ? kebeles.filter((k) => k.subCityId === form.subCityId)
    : kebeles;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (form.fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    const landSize = parseFloat(form.landSizeHectares);
    if (isNaN(landSize) || landSize <= 0) {
      setError('Land size must be greater than 0 hectares.');
      return;
    }

    const payload: Record<string, unknown> = {
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      subCityId: form.subCityId || undefined,
      kebeleId: form.kebeleId || undefined,
      landSizeHectares: landSize,
      primaryCrops: form.primaryCrops.trim() || 'Vegetables',
      pumpFuelType: form.pumpFuelType,
    };

    if (form.pumpFuelType === 'Both') {
      const dL = parseFloat(form.declaredDieselLiters);
      const bL = parseFloat(form.declaredBenzeneLiters);
      if (isNaN(dL) || dL <= 0 || isNaN(bL) || bL <= 0) {
        setError('Both Diesel and Benzene quotas must be greater than 0 L.');
        return;
      }
      payload.declaredDieselLiters = dL;
      payload.declaredBenzeneLiters = bL;
      payload.declaredFuelLiters = dL + bL;
    } else if (form.pumpFuelType === 'Benzene') {
      const bL = parseFloat(form.declaredFuelLiters);
      if (isNaN(bL) || bL <= 0) {
        setError('Benzene monthly quota must be greater than 0 L.');
        return;
      }
      payload.declaredBenzeneLiters = bL;
      payload.declaredFuelLiters = bL;
      payload.declaredDieselLiters = null;
    } else {
      const dL = parseFloat(form.declaredFuelLiters);
      if (isNaN(dL) || dL <= 0) {
        setError('Diesel monthly quota must be greater than 0 L.');
        return;
      }
      payload.declaredDieselLiters = dL;
      payload.declaredFuelLiters = dL;
      payload.declaredBenzeneLiters = null;
    }

    setSaving(true);
    try {
      await api.put(`/farmers/${farmerId}`, payload);
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save farmer changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-bold text-gov-ink">{t('Edit Farmer Data')}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label={t('Close modal')}
          >
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div className="px-4 py-10 text-center text-xs text-slate-500">
            {t('Loading farmer record...')}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 p-4 text-xs">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">{t('Full Name')}</label>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                  required
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-800 focus:border-gov-blue focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">{t('Phone')}</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  required
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-800 focus:border-gov-blue focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">{t('Sub-City')}</label>
                <select
                  value={form.subCityId}
                  onChange={(e) => {
                    const nextSc = e.target.value;
                    const firstKb = kebeles.find((k) => k.subCityId === nextSc)?.id || '';
                    setForm((p) => ({ ...p, subCityId: nextSc, kebeleId: firstKb }));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 focus:border-gov-blue focus:outline-none"
                >
                  {subCities.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">{t('Kebele')}</label>
                <select
                  value={form.kebeleId}
                  onChange={(e) => setForm((p) => ({ ...p, kebeleId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 focus:border-gov-blue focus:outline-none"
                >
                  {filteredKebeles.map((kb) => (
                    <option key={kb.id} value={kb.id}>
                      {kb.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">{t('Land Size (ha)')}</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={form.landSizeHectares}
                onChange={(e) => setForm((p) => ({ ...p, landSizeHectares: e.target.value }))}
                required
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-800 focus:border-gov-blue focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">{t('Crop Type')}</label>
              <CropSelector
                compact
                value={form.primaryCrops}
                onChange={(nextCrops) => setForm((p) => ({ ...p, primaryCrops: nextCrops }))}
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">{t('Pump Fuel Type')}</label>
              <select
                value={form.pumpFuelType}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    pumpFuelType: e.target.value as 'Diesel' | 'Benzene' | 'Both',
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 focus:border-gov-blue focus:outline-none"
              >
                <option value="Diesel">Diesel (ናፍጣ)</option>
                <option value="Benzene">Benzene (ቤንዚል)</option>
                <option value="Both">Both (Diesel + Benzene)</option>
              </select>
            </div>

            {form.pumpFuelType === 'Both' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    {t('Diesel Quota (L)')}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={form.declaredDieselLiters}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, declaredDieselLiters: e.target.value }))
                    }
                    required
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-800 focus:border-gov-blue focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    {t('Benzene Quota (L)')}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={form.declaredBenzeneLiters}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, declaredBenzeneLiters: e.target.value }))
                    }
                    required
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-800 focus:border-gov-blue focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  {t('Monthly Fuel Quota (L)')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={form.declaredFuelLiters}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, declaredFuelLiters: e.target.value }))
                  }
                  required
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-800 focus:border-gov-blue focus:outline-none"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-50"
              >
                {t('Cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gov-blue px-3.5 py-1.5 font-semibold text-white hover:bg-gov-blue/90 disabled:opacity-50"
              >
                <Save size={13} />
                {saving ? t('Saving...') : t('Save Changes')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
