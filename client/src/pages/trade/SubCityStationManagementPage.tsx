import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  CheckSquare,
  Clock3,
  Fuel,
  Loader2,
  MapPin,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { StatCard } from '../../components/common/StatCard';
import { useLanguage } from '../../context/LanguageContext';
import api from '../../services/api';

interface StationRepresentative {
  id: string;
  fullName: string;
  username: string;
  isActive: boolean;
}

interface FuelStationOption {
  id: string;
  code: string;
  name: string;
  nameAmharic: string | null;
  location: string;
  company: string | null;
  isActive: boolean;
  activeRepresentative: StationRepresentative | null;
}

interface AssignedStation {
  assignmentId: string;
  status: 'ACTIVE';
  assignedAt: string;
  updatedAt: string;
  station: FuelStationOption;
}

interface SubCityAssignment {
  id: string;
  code: string;
  name: string;
  nameAmharic: string | null;
  stationCount: number;
  stations: AssignedStation[];
  lastUpdatedAt: string | null;
}

interface AssignmentOverview {
  metrics: {
    totalSubCities: number;
    totalFuelStations: number;
    activeStationAssignments: number;
    subCitiesWithoutAssignedStation: number;
  };
  subCities: SubCityAssignment[];
  stations: FuelStationOption[];
}

type Feedback = { type: 'success' | 'error'; message: string };

export const SubCityStationManagementPage: React.FC = () => {
  const { t } = useLanguage();
  const [overview, setOverview] = useState<AssignmentOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stationSearch, setStationSearch] = useState('');
  const [expandedSubCities, setExpandedSubCities] = useState<Record<string, boolean>>({});
  const [editingSubCityId, setEditingSubCityId] = useState<string | null>(null);
  const [draftStationIds, setDraftStationIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const fetchOverview = async () => {
    setLoading(true);
    try {
      const response = await api.get('/trade/station-assignments');
      if (!response.data.success) {
        throw new Error(response.data.message || 'Failed to load station assignments.');
      }
      setOverview({
        metrics: response.data.metrics,
        subCities: response.data.subCities,
        stations: response.data.stations,
      });
    } catch (error: any) {
      console.error('Failed to load Sub-City station assignments:', error);
      setFeedback({
        type: 'error',
        message: error.response?.data?.message || error.message || t('Failed to load station assignments.'),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchOverview();
  }, []);

  const visibleSubCities = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query || !overview) return overview?.subCities || [];

    return overview.subCities.filter((subCity) =>
      [
        subCity.name,
        subCity.nameAmharic || '',
        subCity.code,
        ...subCity.stations.flatMap(({ station }) => [
          station.name,
          station.nameAmharic || '',
          station.code,
          station.location,
        ]),
      ].some((value) => value.toLowerCase().includes(query))
    );
  }, [overview, search]);

  const visibleStations = useMemo(() => {
    const query = stationSearch.trim().toLowerCase();
    return (overview?.stations || []).filter((station) => {
      const selected = draftStationIds.includes(station.id);
      if (!station.isActive && !selected) return false;
      if (!query) return true;
      return [
        station.name,
        station.nameAmharic || '',
        station.code,
        station.location,
        station.company || '',
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [draftStationIds, overview, stationSearch]);

  const openEditor = (subCity: SubCityAssignment) => {
    setEditingSubCityId(subCity.id);
    setDraftStationIds(subCity.stations.map(({ station }) => station.id));
    setStationSearch('');
    setFeedback(null);
  };

  const closeEditor = () => {
    setEditingSubCityId(null);
    setDraftStationIds([]);
    setStationSearch('');
  };

  const toggleStation = (stationId: string) => {
    setDraftStationIds((current) =>
      current.includes(stationId)
        ? current.filter((id) => id !== stationId)
        : [...current, stationId]
    );
  };

  const saveAssignments = async (subCity: SubCityAssignment) => {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await api.put(`/trade/sub-cities/${subCity.id}/stations`, {
        fuelStationIds: draftStationIds,
      });
      setFeedback({
        type: 'success',
        message: response.data.message || t('Station assignments saved successfully.'),
      });
      closeEditor();
      await fetchOverview();
    } catch (error: any) {
      console.error('Failed to save Sub-City station assignments:', error);
      setFeedback({
        type: 'error',
        message: error.response?.data?.message || t('Failed to save station assignments.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const metrics = overview?.metrics;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-gov-ink">
              {t('Sub-City Station Assignments')}
            </h1>
            <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gov-blue">
              {t('Trade Office')}
            </span>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-gov-muted">
            {t('Farmers can use any active fuel station assigned to their Sub-City. Changes take effect immediately after saving.')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchOverview()}
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-gov-line bg-white px-3 py-2 text-xs font-semibold text-gov-ink shadow-sm transition-colors hover:bg-gray-50 disabled:opacity-60"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          {t('Refresh')}
        </button>
      </header>

      {feedback && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
            ) : (
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} aria-label={t('Dismiss message')}>
            <X size={15} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <StatCard
          title={t('Total Sub-Cities')}
          value={metrics?.totalSubCities ?? '—'}
          note={t('Registered service areas')}
          icon={<Building2 size={18} className="text-gov-blue" />}
        />
        <StatCard
          title={t('Total Fuel Stations')}
          value={metrics?.totalFuelStations ?? '—'}
          note={t('Active and inactive stations')}
          icon={<Fuel size={18} className="text-amber-600" />}
        />
        <StatCard
          title={t('Active Station Assignments')}
          value={metrics?.activeStationAssignments ?? '—'}
          note={t('Authorized Sub-City and station pairs')}
          icon={<ShieldCheck size={18} className="text-emerald-600" />}
        />
        <StatCard
          title={t('Sub-Cities Without a Station')}
          value={metrics?.subCitiesWithoutAssignedStation ?? '—'}
          note={t('No active station assignment')}
          icon={<Users size={18} className="text-rose-600" />}
        />
      </div>

      <section className="overflow-hidden rounded-[13px] border border-gov-line bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gov-line bg-[#fafbfe] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-gov-ink">{t('Manage stations by Sub-City')}</h2>
            <p className="mt-1 text-[11px] text-gov-muted">
              {t('Select multiple active stations. Unselect a station to remove its authorization.')}
            </p>
          </div>
          <label className="relative block w-full sm:max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gov-muted" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('Search Sub-City or assigned station')}
              className="w-full rounded-lg border border-gov-line bg-white py-2 pl-9 pr-3 text-xs text-gov-ink outline-none transition-colors placeholder:text-gov-muted focus:border-gov-blue"
            />
          </label>
        </div>

        <div className="space-y-3 p-3 sm:p-4">
          {loading && !overview ? (
            <div className="py-16 text-center text-xs text-gov-muted">
              <Loader2 size={24} className="mx-auto mb-2 animate-spin text-gov-blue" />
              {t('Loading station assignments...')}
            </div>
          ) : visibleSubCities.length === 0 ? (
            <div className="py-14 text-center text-xs text-gov-muted">
              <Building2 size={30} className="mx-auto mb-2 text-slate-300" />
              {t('No matching Sub-Cities found.')}
            </div>
          ) : (
            visibleSubCities.map((subCity) => {
              const isEditing = editingSubCityId === subCity.id;
              const isExpanded = expandedSubCities[subCity.id] ?? true;
              const originalIds = subCity.stations.map(({ station }) => station.id).sort();
              const draftIds = [...draftStationIds].sort();
              const hasChanges = originalIds.join('|') !== draftIds.join('|');

              return (
                <article key={subCity.id} className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="flex flex-col gap-3 bg-white p-3.5 sm:flex-row sm:items-start sm:justify-between sm:p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-sm text-gov-ink">{subCity.name}</h3>
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                          {subCity.code}
                        </span>
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-gov-blue">
                          {subCity.stationCount} {t('stations')}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-gov-muted">
                        {subCity.stations.length > 0
                          ? subCity.stations.map(({ station }) => station.name).join(', ')
                          : t('No station assigned')}
                      </p>
                      <p className="mt-2 flex items-center gap-1.5 text-[10px] text-gov-muted">
                        <Clock3 size={12} />
                        {subCity.lastUpdatedAt
                          ? `${t('Last updated')}: ${new Date(subCity.lastUpdatedAt).toLocaleString()}`
                          : t('No assignment changes recorded')}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSubCities((current) => ({
                            ...current,
                            [subCity.id]: !isExpanded,
                          }))
                        }
                        className="rounded-lg border border-gov-line bg-white px-3 py-2 text-xs font-semibold text-gov-ink hover:bg-gray-50"
                      >
                        {isExpanded ? t('Hide assigned stations') : t('View assigned stations')}
                      </button>
                      <button
                        type="button"
                        onClick={() => (isEditing ? closeEditor() : openEditor(subCity))}
                        className="rounded-lg bg-gov-blue px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#124b9e]"
                      >
                        {isEditing ? t('Cancel changes') : t('Add / Remove Stations')}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/60 p-3 sm:p-4">
                      {subCity.stations.length === 0 ? (
                        <p className="py-2 text-xs text-slate-500">{t('No stations are currently assigned.')}</p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                          {subCity.stations.map(({ assignmentId, station }) => (
                            <div
                              key={assignmentId}
                              className="flex min-w-0 items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3"
                            >
                              <MapPin size={15} className="mt-0.5 shrink-0 text-gov-blue" />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="break-words text-xs font-semibold text-gov-ink">{station.name}</span>
                                  <span className="font-mono text-[10px] text-slate-500">{station.code}</span>
                                  <span
                                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                      station.isActive
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-rose-50 text-rose-700'
                                    }`}
                                  >
                                    {station.isActive ? t('Station active') : t('Station inactive')}
                                  </span>
                                </div>
                                <p className="mt-1 text-[10px] text-gov-muted">{station.location}</p>
                                <p className="mt-1 text-[10px] text-slate-600">
                                  {station.activeRepresentative
                                    ? `${t('Representative')}: ${station.activeRepresentative.fullName}`
                                    : t('No active representative')}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {isEditing && (
                    <div className="border-t border-blue-100 bg-blue-50/40 p-3 sm:p-4">
                      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h4 className="text-xs font-bold text-gov-ink">{t('Choose authorized fuel stations')}</h4>
                          <p className="mt-1 text-[10px] text-gov-muted">
                            {t('Selected stations remain authorized. Clear a selected station to remove it.')}
                          </p>
                        </div>
                        <span className="w-fit rounded-full border border-blue-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-gov-blue">
                          {draftStationIds.length} {t('selected')}
                        </span>
                      </div>

                      <label className="relative mb-3 block w-full sm:max-w-sm">
                        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gov-muted" />
                        <input
                          type="search"
                          value={stationSearch}
                          onChange={(event) => setStationSearch(event.target.value)}
                          placeholder={t('Search fuel stations')}
                          className="w-full rounded-lg border border-gov-line bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-gov-blue"
                        />
                      </label>

                      <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
                        {visibleStations.map((station) => {
                          const selected = draftStationIds.includes(station.id);
                          const disabled = !station.isActive && !selected;
                          return (
                            <label
                              key={station.id}
                              className={`flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
                                selected
                                  ? 'border-blue-300 bg-blue-50'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                              } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                disabled={disabled}
                                onChange={() => toggleStation(station.id)}
                                className="mt-0.5 h-4 w-4 shrink-0 accent-blue-700"
                              />
                              {selected ? (
                                <CheckSquare size={15} className="mt-0.5 shrink-0 text-gov-blue" />
                              ) : (
                                <Fuel size={15} className="mt-0.5 shrink-0 text-slate-400" />
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-gov-ink">
                                  <span>{station.name}</span>
                                  <span className="font-mono text-[10px] text-slate-500">{station.code}</span>
                                </span>
                                <span className="mt-1 block text-[10px] text-gov-muted">{station.location}</span>
                                <span className="mt-1 block text-[10px] text-slate-600">
                                  {station.activeRepresentative
                                    ? `${t('Representative')}: ${station.activeRepresentative.fullName}`
                                    : t('No active representative')}
                                </span>
                                {!station.isActive && (
                                  <span className="mt-1 block text-[10px] font-semibold text-rose-700">
                                    {t('Inactive stations cannot be newly assigned.')}
                                  </span>
                                )}
                              </span>
                            </label>
                          );
                        })}
                        {visibleStations.length === 0 && (
                          <p className="col-span-full py-4 text-center text-xs text-gov-muted">
                            {t('No matching active stations.')}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex flex-col-reverse gap-2 border-t border-blue-100 pt-3 sm:flex-row sm:justify-end">
                        <button
                          type="button"
                          onClick={closeEditor}
                          disabled={saving}
                          className="rounded-lg border border-gov-line bg-white px-4 py-2 text-xs font-semibold text-gov-ink hover:bg-gray-50 disabled:opacity-60"
                        >
                          {t('Cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void saveAssignments(subCity)}
                          disabled={saving || !hasChanges}
                          className="inline-flex items-center justify-center gap-2 rounded-lg bg-gov-blue px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#124b9e] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                          {saving ? t('Saving...') : t('Save changes')}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};

export default SubCityStationManagementPage;
