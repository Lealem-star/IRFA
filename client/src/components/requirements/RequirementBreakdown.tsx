import React, { useMemo, useState } from 'react';
import { Edit3, MapPin, Search, X } from 'lucide-react';
import { RequirementSubCity } from '../../utils/monthlyRequirement';
import { useLanguage } from '../../context/LanguageContext';

interface FlatFarmerRow {
  farmerId: string;
  farmerName: string;
  farmerCode: string;
  subCityId: string;
  subCityName: string;
  kebeleId: string;
  kebeleName: string;
  fuelTypes: string[];
  dieselLiters: number;
  benzeneLiters: number;
  quotaLiters: number;
  assignedStations: string[];
}

const stripFuelSuffix = (name: string) =>
  name.replace(/\s*\((?:ናፍጣ|ቤንዚል|Diesel|Benzene)\)\s*$/i, '').trim();

const isBenzeneFuel = (fuelTypeName: string) =>
  /benzene|benzine|petrol|ቤንዚል|ቤንዚን/i.test(fuelTypeName);

interface RequirementBreakdownProps {
  subCities: RequirementSubCity[];
  selectable?: boolean;
  excludedFarmerIds?: Set<string>;
  onToggleFarmer?: (farmerId: string) => void;
  onToggleAllFiltered?: (farmerIds: string[], shouldInclude: boolean) => void;
  onEditFarmer?: (farmerId: string) => void;
}

export const RequirementBreakdown: React.FC<RequirementBreakdownProps> = ({
  subCities,
  selectable = false,
  excludedFarmerIds,
  onToggleFarmer,
  onToggleAllFiltered,
  onEditFarmer,
}) => {
  const { t } = useLanguage();
  const [selectedSubCityId, setSelectedSubCityId] = useState<string>('ALL');
  const [selectedKebeleId, setSelectedKebeleId] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');

  const availableKebeles = useMemo(() => {
    const sourceSubCities =
      selectedSubCityId === 'ALL'
        ? subCities
        : subCities.filter((sc) => sc.id === selectedSubCityId);

    const kebelesMap = new Map<string, { id: string; name: string }>();
    for (const sc of sourceSubCities) {
      for (const kb of sc.kebeles) {
        if (!kebelesMap.has(kb.id)) {
          kebelesMap.set(kb.id, { id: kb.id, name: kb.name });
        }
      }
    }
    return Array.from(kebelesMap.values());
  }, [subCities, selectedSubCityId]);

  const flatRows = useMemo<FlatFarmerRow[]>(() => {
    const q = search.trim().toLowerCase();
    const byFarmer = new Map<string, FlatFarmerRow>();

    for (const sc of subCities) {
      if (selectedSubCityId !== 'ALL' && sc.id !== selectedSubCityId) continue;

      for (const kb of sc.kebeles) {
        if (selectedKebeleId !== 'ALL' && kb.id !== selectedKebeleId) continue;

        for (const f of kb.farmers) {
          const cleanName = stripFuelSuffix(f.farmerName);
          if (q) {
            const matchName = cleanName.toLowerCase().includes(q) || f.farmerName.toLowerCase().includes(q);
            const matchCode = f.farmerCode.toLowerCase().includes(q);
            if (!matchName && !matchCode) continue;
          }

          const existing = byFarmer.get(f.farmerId);
          const isBenzene = isBenzeneFuel(f.fuelTypeName);

          if (existing) {
            if (!existing.fuelTypes.includes(f.fuelTypeName)) {
              existing.fuelTypes.push(f.fuelTypeName);
            }
            if (isBenzene) {
              existing.benzeneLiters += f.quotaLiters;
            } else {
              existing.dieselLiters += f.quotaLiters;
            }
            existing.quotaLiters += f.quotaLiters;
            if (f.assignedStation && !existing.assignedStations.includes(f.assignedStation)) {
              existing.assignedStations.push(f.assignedStation);
            }
          } else {
            byFarmer.set(f.farmerId, {
              farmerId: f.farmerId,
              farmerName: cleanName,
              farmerCode: f.farmerCode,
              subCityId: sc.id,
              subCityName: sc.name,
              kebeleId: kb.id,
              kebeleName: kb.name,
              fuelTypes: [f.fuelTypeName],
              dieselLiters: isBenzene ? 0 : f.quotaLiters,
              benzeneLiters: isBenzene ? f.quotaLiters : 0,
              quotaLiters: f.quotaLiters,
              assignedStations: f.assignedStation ? [f.assignedStation] : [],
            });
          }
        }
      }
    }

    return Array.from(byFarmer.values());
  }, [subCities, selectedSubCityId, selectedKebeleId, search]);

  const filteredUniqueFarmerIds = useMemo(
    () => flatRows.map((r) => r.farmerId),
    [flatRows],
  );

  const allFilteredSelected =
    filteredUniqueFarmerIds.length > 0 &&
    filteredUniqueFarmerIds.every((id) => !excludedFarmerIds?.has(id));

  const someFilteredSelected =
    filteredUniqueFarmerIds.some((id) => !excludedFarmerIds?.has(id)) && !allFilteredSelected;

  const handleSubCityChange = (nextSubCityId: string) => {
    setSelectedSubCityId(nextSubCityId);
    setSelectedKebeleId('ALL');
  };

  if (subCities.length === 0) {
    return (
      <div className="px-4 py-8 text-center text-sm text-slate-500">
        {t('No eligible farmers are available for this requirement.')}
      </div>
    );
  }

  return (
    <div>
      {/* Sub-City -> Kebele Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        <div className="flex items-center gap-1.5">
          <label htmlFor="req-subcity-filter" className="text-[11px] font-semibold text-slate-600">
            {t('Sub-City:')}
          </label>
          <select
            id="req-subcity-filter"
            value={selectedSubCityId}
            onChange={(e) => handleSubCityChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-gov-blue focus:outline-none"
          >
            <option value="ALL">{t('All Sub-Cities')} ({subCities.length})</option>
            {subCities.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.name} ({sc.farmerCount})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="req-kebele-filter" className="text-[11px] font-semibold text-slate-600">
            {t('Kebele:')}
          </label>
          <select
            id="req-kebele-filter"
            value={selectedKebeleId}
            onChange={(e) => setSelectedKebeleId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-gov-blue focus:outline-none"
          >
            <option value="ALL">{t('All Kebeles')} ({availableKebeles.length})</option>
            {availableKebeles.map((kb) => (
              <option key={kb.id} value={kb.id}>
                {kb.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative ml-auto min-w-[200px] flex-1 sm:max-w-xs">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search farmer name or ID...')}
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder-slate-400 focus:border-gov-blue focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label={t('Clear search')}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Farmer List Table */}
      <div className="overflow-x-auto bg-white">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-500">
            <tr>
              {selectable && (
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someFilteredSelected;
                    }}
                    onChange={(e) =>
                      onToggleAllFiltered?.(filteredUniqueFarmerIds, e.target.checked)
                    }
                    title={allFilteredSelected ? t('Unselect all filtered farmers') : t('Select all filtered farmers')}
                    className="h-3.5 w-3.5 cursor-pointer rounded border-slate-300 text-gov-blue focus:ring-gov-blue"
                  />
                </th>
              )}
              <th className="w-10 px-3 py-2.5 text-center">#</th>
              <th className="px-3 py-2.5">{t('Farmer Name')}</th>
              <th className="px-3 py-2.5">{t('Farmer ID')}</th>
              <th className="px-3 py-2.5">{t('Sub-City')}</th>
              <th className="px-3 py-2.5">{t('Kebele')}</th>
              <th className="px-3 py-2.5">{t('Fuel Type')}</th>
              <th className="px-3 py-2.5 text-right">{t('Monthly Quota')}</th>
              <th className="px-3 py-2.5">{t('Assigned Station')}</th>
              {selectable && <th className="px-3 py-2.5 text-center">{t('Request')}</th>}
              {onEditFarmer && <th className="px-3 py-2.5 text-right">{t('Edit')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {flatRows.length === 0 ? (
              <tr>
                <td colSpan={8 + (selectable ? 2 : 0) + (onEditFarmer ? 1 : 0)} className="px-4 py-8 text-center text-xs text-slate-500">
                  {t('No farmers match the selected Sub-City / Kebele filter.')}
                </td>
              </tr>
            ) : (
              flatRows.map((farmer, index) => {
                const isExcluded = selectable && excludedFarmerIds?.has(farmer.farmerId);
                const isBothFuel = farmer.fuelTypes.length > 1;
                const stationText = farmer.assignedStations.join(', ') || t('Pending Trade assignment');
                return (
                  <tr
                    key={farmer.farmerId}
                    className={`transition-colors ${
                      isExcluded ? 'bg-slate-50/70 text-slate-400' : 'text-slate-700 hover:bg-slate-50/60'
                    }`}
                  >
                    {selectable && (
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={!isExcluded}
                          onChange={() => onToggleFarmer?.(farmer.farmerId)}
                          aria-label={`${t('Include')} ${farmer.farmerName} ${t('in request')}`}
                          className="h-3.5 w-3.5 cursor-pointer rounded border-slate-300 text-gov-blue focus:ring-gov-blue"
                        />
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-center font-mono text-[11px] text-slate-400">
                      {index + 1}
                    </td>
                    <td className={`px-3 py-2.5 font-semibold ${isExcluded ? 'line-through' : 'text-slate-800'}`}>
                      {farmer.farmerName}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-gov-blue">{farmer.farmerCode}</td>
                    <td className="px-3 py-2.5">{farmer.subCityName}</td>
                    <td className="px-3 py-2.5">{farmer.kebeleName}</td>
                    <td className="px-3 py-2.5">
                      {isBothFuel ? (
                        <span className="inline-flex items-center rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700">
                          {t('Both')}
                        </span>
                      ) : (
                        farmer.fuelTypes[0]
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                      <div>{farmer.quotaLiters.toLocaleString()} L</div>
                      {isBothFuel && (
                        <div className="text-[10px] font-normal text-slate-500">
                          {farmer.dieselLiters.toLocaleString()}D + {farmer.benzeneLiters.toLocaleString()}B
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} className="shrink-0 text-gov-blue" />
                        <span>{stationText}</span>
                      </span>
                    </td>
                    {selectable && (
                      <td className="px-3 py-2.5 text-center">
                        {isExcluded ? (
                          <span className="inline-block rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                            {t('Excluded')}
                          </span>
                        ) : (
                          <span className="inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            {t('Included')}
                          </span>
                        )}
                      </td>
                    )}
                    {onEditFarmer && (
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onEditFarmer(farmer.farmerId)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-gov-blue hover:border-gov-blue/40 hover:bg-blue-50"
                          title={`${t('Edit')} ${farmer.farmerName}`}
                        >
                          <Edit3 size={11} />
                          <span>{t('Edit')}</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
