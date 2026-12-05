import React, { useMemo, useState } from 'react';
import { Check, Search, Sprout, X } from 'lucide-react';
import { BAHIR_DAR_CROP_CATEGORIES, formatCropValue } from '../../data/bahirDarCrops';
import { useLanguage } from '../../context/LanguageContext';

interface CropSelectorProps {
  value: string;
  onChange: (nextValue: string) => void;
  compact?: boolean;
}

export const CropSelector: React.FC<CropSelectorProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  const { t } = useLanguage();
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const selectedList = useMemo(
    () =>
      value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [value],
  );

  const toggleCrop = (label: string) => {
    const exists = selectedList.includes(label);
    const next = exists
      ? selectedList.filter((item) => item !== label)
      : [...selectedList, label];
    onChange(next.join(', '));
  };

  const visibleCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BAHIR_DAR_CROP_CATEGORIES.filter(
      (cat) => activeCategory === 'ALL' || cat.id === activeCategory,
    )
      .map((cat) => ({
        ...cat,
        crops: cat.crops.filter((c) => {
          if (!q) return true;
          return (
            c.am.toLowerCase().includes(q) ||
            c.en.toLowerCase().includes(q) ||
            cat.am.toLowerCase().includes(q) ||
            cat.en.toLowerCase().includes(q)
          );
        }),
      }))
      .filter((cat) => cat.crops.length > 0);
  }, [activeCategory, search]);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
      {/* Selected Crops Summary */}
      <div className="flex flex-wrap items-center gap-1.5 min-h-[26px]">
        {selectedList.length === 0 ? (
          <span className="text-[11px] text-slate-400 flex items-center gap-1">
            <Sprout size={12} />
            <span>{t('Select one or more crops below')}</span>
          </span>
        ) : (
          selectedList.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900"
            >
              <span>{item}</span>
              <button
                type="button"
                onClick={() => toggleCrop(item)}
                className="text-emerald-700 hover:text-emerald-950"
                aria-label={`${t('Remove')} ${item}`}
              >
                <X size={11} />
              </button>
            </span>
          ))
        )}
      </div>

      {/* Search & Category Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[160px]">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search crop')}
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder-slate-400 focus:border-gov-blue focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label={t('Clear crop search')}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setActiveCategory('ALL')}
          className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
            activeCategory === 'ALL'
              ? 'bg-[#12315B] text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
          }`}
        >
          {t('All')}
        </button>
        {BAHIR_DAR_CROP_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategory(cat.id)}
            className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
              activeCategory === cat.id
                ? 'bg-[#12315B] text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {cat.am} ({cat.en})
          </button>
        ))}
      </div>

      {/* Categorized Crop Grid */}
      <div className={`${compact ? 'max-h-40' : 'max-h-56'} overflow-y-auto space-y-2.5 pr-1`}>
        {visibleCategories.length === 0 ? (
          <p className="text-center text-xs text-slate-400 py-4">
            {t('No matching crops found.')}
          </p>
        ) : (
          visibleCategories.map((cat) => (
            <div key={cat.id} className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                {cat.am} · {cat.en}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cat.crops.map((crop) => {
                  const formatted = formatCropValue(crop);
                  const isSelected = selectedList.includes(formatted);
                  return (
                    <button
                      key={formatted}
                      type="button"
                      onClick={() => toggleCrop(formatted)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-gov-blue/50 hover:bg-blue-50/40'
                      }`}
                    >
                      {isSelected && <Check size={11} />}
                      <span>{crop.am}</span>
                      <span className={isSelected ? 'text-emerald-100' : 'text-slate-400'}>
                        ({crop.en})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
