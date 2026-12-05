import React, { useEffect, useState, useMemo } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import api from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import {
  Building2,
  Search,
  RefreshCw,
  CheckCircle2,
  X,
  AlertCircle,
  MapPin,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  UserCheck,
  Layers,
  Edit2,
  Users,
  Fuel,
  Info,
  Loader2,
} from 'lucide-react';

interface FarmerEntry {
  id: string;
  farmerId: string;
  farmerCode: string;
  fullName: string;
  phone: string;
  kebeleId: string;
  kebeleName: string;
  subCityId: string;
  subCityName: string;
  fuelTypeId: string;
  fuelTypeName: string;
  monthlyQuota: number;
  assignedStation?: {
    id: string;
    name: string;
    code: string;
    location: string;
  } | null;
}

interface KebeleGroup {
  id: string;
  name: string;
  code: string;
  totalFarmers: number;
  totalLiters: number;
  dieselLiters: number;
  benzeneLiters: number;
  farmers: FarmerEntry[];
}

interface SubCityGroup {
  id: string;
  name: string;
  code: string;
  nameAmharic: string | null;
  totalFarmers: number;
  totalLiters: number;
  dieselLiters: number;
  benzeneLiters: number;
  station?: {
    id: string;
    name: string;
    code: string;
    location: string;
    company?: string | null;
  } | null;
  kebeles: KebeleGroup[];
}

interface StationOption {
  id: string;
  code: string;
  name: string;
  nameAmharic: string | null;
  location: string;
  company: string | null;
  isActive: boolean;
  phone?: string | null;
}

export const StationAssignmentPage: React.FC = () => {
  const { t } = useLanguage();
  const [subCities, setSubCities] = useState<SubCityGroup[]>([]);
  const [stations, setStations] = useState<StationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedSubCityFilter, setSelectedSubCityFilter] = useState('ALL');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Expand / collapse states
  const [expandedSubCities, setExpandedSubCities] = useState<Record<string, boolean>>({});
  const [expandedKebeles, setExpandedKebeles] = useState<Record<string, boolean>>({});

  // Reassignment Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSubCity, setSelectedSubCity] = useState<SubCityGroup | null>(null);
  const [targetStationId, setTargetStationId] = useState('');
  const [reassignNotes, setReassignNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [overviewRes, stationsRes] = await Promise.all([
        api.get('/trade/station-assignment-overview'),
        api.get('/meta/stations'),
      ]);

      if (overviewRes.data.success) {
        const scList: SubCityGroup[] = overviewRes.data.subCities || [];
        setSubCities(scList);

        // Auto-expand all sub-cities by default
        const expSc: Record<string, boolean> = {};
        scList.forEach((sc) => {
          expSc[sc.id] = true;
        });
        setExpandedSubCities(expSc);
      }

      if (stationsRes.data.success) {
        const activeStations = (stationsRes.data.stations || []).filter((s: StationOption) => s.isActive);
        setStations(activeStations);
      }
    } catch (err: any) {
      console.error('Failed to load station assignment data:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load administrative station assignments.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered hierarchy
  const filteredSubCities = useMemo(() => {
    const q = search.trim().toLowerCase();

    return subCities
      .filter((sc) => {
        if (selectedSubCityFilter !== 'ALL' && sc.id !== selectedSubCityFilter) {
          return false;
        }
        return true;
      })
      .map((sc) => {
        if (!q) return sc;

        const scMatches =
          sc.name.toLowerCase().includes(q) ||
          sc.code.toLowerCase().includes(q) ||
          (sc.station &&
            (sc.station.name.toLowerCase().includes(q) || sc.station.code.toLowerCase().includes(q)));

        const filteredKebeles = sc.kebeles
          .map((kb) => {
            const kbMatches = kb.name.toLowerCase().includes(q) || kb.code.toLowerCase().includes(q);
            const filteredFarmers = kb.farmers.filter(
              (f) =>
                f.fullName.toLowerCase().includes(q) ||
                f.farmerCode.toLowerCase().includes(q) ||
                (f.phone && f.phone.includes(q))
            );

            if (scMatches || kbMatches) {
              return kb;
            }

            if (filteredFarmers.length > 0) {
              return {
                ...kb,
                farmers: filteredFarmers,
              };
            }

            return null;
          })
          .filter(Boolean) as KebeleGroup[];

        if (scMatches || filteredKebeles.length > 0) {
          return {
            ...sc,
            kebeles: filteredKebeles.length > 0 ? filteredKebeles : sc.kebeles,
          };
        }

        return null;
      })
      .filter(Boolean) as SubCityGroup[];
  }, [subCities, search, selectedSubCityFilter]);

  // Aggregate Metrics
  const totalSubCitiesCount = subCities.length;
  const totalKebelesCount = useMemo(
    () => subCities.reduce((acc, sc) => acc + (sc.kebeles?.length || 0), 0),
    [subCities]
  );
  const totalFarmersCount = useMemo(
    () => subCities.reduce((acc, sc) => acc + (sc.totalFarmers || 0), 0),
    [subCities]
  );
  const assignedStationsCount = useMemo(() => {
    const uniqueStationIds = new Set<string>();
    subCities.forEach((sc) => {
      if (sc.station?.id) uniqueStationIds.add(sc.station.id);
    });
    return uniqueStationIds.size;
  }, [subCities]);

  // Open Reassign Modal
  const handleOpenReassign = (sc: SubCityGroup) => {
    setSelectedSubCity(sc);
    setTargetStationId(sc.station?.id || (stations[0]?.id ?? ''));
    setReassignNotes(`Official administrative assignment for ${sc.name} Sub-City`);
    setModalError(null);
    setModalOpen(true);
  };

  // Submit Reassignment
  const handleReassignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubCity || !targetStationId) return;

    setSubmitting(true);
    setModalError(null);

    try {
      const res = await api.post('/trade/assign-subcity-station', {
        subCityId: selectedSubCity.id,
        fuelStationId: targetStationId,
        notes: reassignNotes.trim() || undefined,
      });

      if (res.data.success) {
        setModalOpen(false);
        setFeedback({
          type: 'success',
          message: res.data.message || `Station successfully designated for ${selectedSubCity.name}.`,
        });
        await fetchData();
      }
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to update station assignment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-bold tracking-tight text-gov-ink">{t("Station Assignment (የነዳጅ ማደያ ምደባ)")}</h1>
            <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              One-Time Administrative Arrangement
            </span>
          </div>
          <p className="text-xs text-gov-muted">
            Establish the official municipal station distribution policy mapping Sub-Cities, Kebeles, and Farmers to designated Bahir Dar fuel stations.
          </p>
        </div>

        <button
          onClick={fetchData}
          disabled={loading}
          className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink text-xs font-semibold px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs shrink-0"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin text-gov-muted' : 'text-gov-muted'} />
          <span>{t("Refresh Assignments")}</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium animate-fadeIn ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex min-w-0 flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 p-0.5">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Policy Guarantee Banner */}
      <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 text-blue-950 flex items-start gap-3 shadow-2xs">
        <ShieldCheck size={20} className="text-gov-blue shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed">
          <p className="font-semibold text-gov-blue">{t("Stable Administrative Distribution Arrangement")}</p>
          <p className="text-blue-900/90 mt-0.5">
            Station assignment is a <strong>{t("one-time setup")}</strong> and remains stable across all monthly allocations. When the Agriculture Office submits monthly requirements, farmers automatically route to their designated stations without requiring monthly re-assignment. Any station reassignment performed here is an authorized policy change recorded in the official audit ledger.
          </p>
        </div>
      </div>

      {/* Overview KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          title={t("Administrative Sub-Cities")}
          value={totalSubCitiesCount}
          note="Bahir Dar urban & rural sectors"
          icon={<Layers size={18} className="text-gov-blue" />}
        />
        <StatCard
          title={t("Total Kebeles")}
          value={totalKebelesCount}
          note="Mapped administrative units"
          icon={<Building2 size={18} className="text-slate-600" />}
        />
        <StatCard
          title={t("Covered Farmers")}
          value={totalFarmersCount}
          note="Eligible irrigation farmers"
          icon={<Users size={18} className="text-emerald-600" />}
        />
        <StatCard
          title={t("Designated Stations")}
          value={`${assignedStationsCount} / ${stations.length}`}
          note="Licensed municipal stations active"
          icon={<Fuel size={18} className="text-amber-600" />}
        />
      </div>

      {/* Main Hierarchy Workspace */}
      <div className="bg-white border border-gov-line rounded-[13px] shadow-sm overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-4 border-b border-gov-line flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 bg-[#fafbfe]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gov-ink">{t("Filter Sub-City:")}</span>
            <select
              value={selectedSubCityFilter}
              onChange={(e) => setSelectedSubCityFilter(e.target.value)}
              className="w-full sm:w-auto min-w-0 text-xs px-2.5 py-1.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
            >
              <option value="ALL">All Sub-Cities ({subCities.length})</option>
              {subCities.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="relative min-w-0 w-full sm:max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gov-muted" />
            <input
              type="text"
              placeholder={t("Search Sub-City, Kebele, farmer, or station...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gov-line rounded-lg text-gov-ink placeholder-gov-muted focus:outline-none focus:border-gov-blue transition-colors"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gov-muted hover:text-gov-ink"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Hierarchical Content Tree */}
        <div className="p-4 space-y-4">
          {loading ? (
            <div className="py-16 text-center text-gov-muted text-xs">
              <Loader2 size={24} className="animate-spin mx-auto mb-2 text-gov-blue" />
              <span>{t("Loading administrative hierarchy and station assignments...")}</span>
            </div>
          ) : filteredSubCities.length === 0 ? (
            <div className="py-16 text-center text-gov-muted">
              <Building2 size={36} className="mx-auto mb-2 text-slate-300" />
              <p className="font-semibold text-gov-ink text-sm">{t("No matching hierarchy records")}</p>
              <p className="text-xs text-gov-muted mt-0.5">{t("Try clearing your search query or filter.")}</p>
            </div>
          ) : (
            filteredSubCities.map((sc) => {
              const isScExp = expandedSubCities[sc.id] ?? true;

              return (
                <div key={sc.id} className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                  {/* LEVEL 1: SUB-CITY ROW */}
                  <div className="bg-[#f0f4fa] p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-200">
                    <div
                      className="flex items-center gap-2.5 cursor-pointer select-none flex-1"
                      onClick={() =>
                        setExpandedSubCities((prev) => ({ ...prev, [sc.id]: !prev[sc.id] }))
                      }
                    >
                      <button className="text-slate-500 hover:text-slate-800 p-0.5">
                        {isScExp ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                      </button>
                      <div>
                        <div className="font-bold text-sm text-[#12315B] flex items-center gap-2">
                          <span>{sc.name}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white text-slate-600 border border-slate-200">
                            {sc.code}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{sc.kebeles.length} Kebeles</span>
                          <span>•</span>
                          <span>{sc.totalFarmers} Farmers</span>
                          <span>•</span>
                          <span>Total Demand: {sc.totalLiters.toLocaleString()} L</span>
                        </div>
                      </div>
                    </div>

                    {/* Designated Station Badge & Reassign Action */}
                    <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-200/60">
                      {sc.station ? (
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-blue-200 shadow-2xs">
                          <MapPin size={13} className="text-gov-blue shrink-0" />
                          <div className="text-left">
                            <div className="font-bold text-xs text-gov-ink flex items-center gap-1.5">
                              <span>{sc.station.name}</span>
                              <span className="text-[10px] font-mono px-1 rounded bg-blue-50 text-gov-blue font-bold">
                                {sc.station.code}
                              </span>
                            </div>
                            <div className="text-[10px] text-gov-muted truncate max-w-[180px]">
                              {sc.station.location}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-1.5">
                          <AlertCircle size={13} className="text-amber-600" />
                          <span>{t("No Station Designated")}</span>
                        </div>
                      )}

                      <button
                        onClick={() => handleOpenReassign(sc)}
                        className="px-3 py-1.5 rounded-lg bg-gov-blue hover:bg-[#124b9e] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs shrink-0"
                      >
                        <Edit2 size={12} />
                        <span>{sc.station ? 'Change Station' : 'Designate Station'}</span>
                      </button>
                    </div>
                  </div>

                  {/* LEVEL 2 & 3: KEBELES & FARMERS */}
                  {isScExp && (
                    <div className="p-3 bg-white space-y-3">
                      {sc.kebeles.map((kb) => {
                        const isKbExp = expandedKebeles[kb.id] ?? false;

                        return (
                          <div key={kb.id} className="border border-slate-200 rounded-lg overflow-hidden">
                            {/* KEBELE HEADER */}
                            <div
                              onClick={() =>
                                setExpandedKebeles((prev) => ({ ...prev, [kb.id]: !prev[kb.id] }))
                              }
                              className="bg-slate-50/80 hover:bg-slate-100/70 p-2.5 flex flex-wrap items-start sm:items-center justify-between gap-2 text-xs cursor-pointer select-none border-b border-slate-100"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <button className="text-slate-400 hover:text-slate-700">
                                  {isKbExp ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                </button>
                                <span className="font-semibold text-slate-800">{kb.name}</span>
                                <span className="text-[10px] font-mono px-1 rounded bg-slate-200/60 text-slate-600">
                                  {kb.code}
                                </span>
                                <span className="text-slate-400 text-[11px]">
                                  ({kb.farmers.length} Farmers • {kb.totalLiters.toLocaleString()} L)
                                </span>
                              </div>

                              <div className="text-[11px] text-gov-muted flex items-center gap-1.5">
                                <span className="hidden sm:inline">{t("Assigned:")}</span>
                                <span className="font-semibold text-gov-ink">
                                  {sc.station?.name || 'Inherited from Sub-City'}
                                </span>
                              </div>
                            </div>

                            {/* FARMER LIST TABLE */}
                            {isKbExp && (
                              <>
                              <div className="block sm:hidden p-2 space-y-2">
                                {kb.farmers.length === 0 ? (
                                  <div className="py-4 text-center text-slate-400 text-xs">
                                    {t("No farmers registered in this Kebele.")}
                                  </div>
                                ) : (
                                  kb.farmers.map((f, idx) => (
                                    <div key={f.id} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 text-xs">
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                          <div className="font-semibold text-slate-800 break-words">{f.fullName}</div>
                                          <div className="font-mono text-[11px] text-gov-blue">{f.farmerCode}</div>
                                        </div>
                                        <span className="text-[10px] text-slate-400 shrink-0">#{idx + 1}</span>
                                      </div>
                                      <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2">
                                        <div>
                                          <div className="text-[10px] text-slate-500">{t("Phone")}</div>
                                          <div className="text-slate-700 break-words">{f.phone || '—'}</div>
                                        </div>
                                        <div>
                                          <div className="text-[10px] text-slate-500">{t("Fuel Type")}</div>
                                          <div className="text-slate-700">{f.fuelTypeName}</div>
                                        </div>
                                        <div>
                                          <div className="text-[10px] text-slate-500">{t("Monthly Quota")}</div>
                                          <div className="font-mono font-bold text-slate-800">{f.monthlyQuota.toLocaleString()} L</div>
                                        </div>
                                        <div className="min-w-0">
                                          <div className="text-[10px] text-slate-500">{t("Assigned Station")}</div>
                                          <div className="text-slate-700 break-words">
                                            {sc.station?.name || f.assignedStation?.name || t('Unassigned')}
                                            {sc.station?.code && <span className="text-[10px] text-slate-400"> ({sc.station.code})</span>}
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                              <div className="hidden sm:block overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                  <thead>
                                    <tr className="bg-slate-50/40 border-b border-slate-100 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider">
                                      <th className="py-2 px-3">#</th>
                                      <th className="py-2 px-3">{t("Farmer Name")}</th>
                                      <th className="py-2 px-3">{t("Farmer ID")}</th>
                                      <th className="py-2 px-3">{t("Phone")}</th>
                                      <th className="py-2 px-3">{t("Fuel Type")}</th>
                                      <th className="py-2 px-3 text-right">{t("Monthly Quota")}</th>
                                      <th className="py-2 px-3">{t("Assigned Station")}</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {kb.farmers.map((f, idx) => (
                                      <tr key={f.id} className="hover:bg-slate-50/60 transition-colors">
                                        <td className="py-2 px-3 text-slate-400 text-[11px]">{idx + 1}</td>
                                        <td className="py-2 px-3 font-semibold text-slate-800">{f.fullName}</td>
                                        <td className="py-2 px-3 font-mono text-[11px] text-gov-blue">{f.farmerCode}</td>
                                        <td className="py-2 px-3 text-slate-600 font-mono text-[11px]">{f.phone || '—'}</td>
                                        <td className="py-2 px-3">
                                          <span className="px-1.5 py-0.2 rounded text-[10.5px] bg-blue-50 text-gov-blue font-medium border border-blue-100">
                                            {f.fuelTypeName}
                                          </span>
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                                          {f.monthlyQuota.toLocaleString()} L
                                        </td>
                                        <td className="py-2 px-3">
                                          <div className="flex items-center gap-1 text-slate-700">
                                            <MapPin size={11} className="text-gov-blue shrink-0" />
                                            <span className="font-medium">
                                              {sc.station?.name || f.assignedStation?.name || 'Unassigned'}
                                            </span>
                                            {sc.station?.code && (
                                              <span className="text-[9.5px] font-mono text-slate-400">
                                                ({sc.station.code})
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                    {kb.farmers.length === 0 && (
                                      <tr>
                                        <td colSpan={7} className="py-4 text-center text-slate-400 text-xs">
                                          {t("No farmers registered in this Kebele.")}
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ==================== REASSIGN STATION MODAL ==================== */}
      {modalOpen && selectedSubCity && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-gov-line animate-scaleIn">
            <div className="p-5 border-b border-gov-line flex items-center justify-between bg-[#fafbfe]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-gov-blue grid place-items-center">
                  <Building2 size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-gov-ink">{t("Designate Fuel Station")}</h3>
                  <p className="text-xs text-gov-muted mt-0.5">
                    {t("Assign authorized station for")} {selectedSubCity.name} {t("Sub-City")} ({selectedSubCity.code})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="text-gov-muted hover:text-gov-ink p-1 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleReassignSubmit} className="p-5 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Current Station Info */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-[10.5px] uppercase font-bold text-slate-500">{t("Current Arrangement")}</span>
                <div className="font-semibold text-slate-800 text-xs">
                  {selectedSubCity.station ? (
                    <span className="flex items-center gap-1.5">
                      <MapPin size={12} className="text-gov-blue" />
                      {selectedSubCity.station.name} ({selectedSubCity.station.code}) — {selectedSubCity.station.location}
                    </span>
                  ) : (
                    <span className="text-amber-700">{t("No designated station assigned currently.")}</span>
                  )}
                </div>
                <p className="text-[10.5px] text-slate-500 mt-1">
                  {t("Applies to")} {selectedSubCity.totalFarmers} {t("registered farmers across")} {selectedSubCity.kebeles.length} {t("Kebeles")}.
                </p>
              </div>

              {/* Station Selection */}
              <div>
                <label className="block font-semibold text-gov-ink mb-1.5">
                  {t("Select Designated Municipal Fuel Station *")}
                </label>
                <select
                  value={targetStationId}
                  onChange={(e) => setTargetStationId(e.target.value)}
                  required
                  className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue text-xs"
                >
                  {stations.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.code} — {st.name} ({st.location})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gov-muted mt-1">
                  {t("Selecting a station permanently maps all farmers in this Sub-City to this station for monthly fuel distribution.")}
                </p>
              </div>

              {/* Official Reason / Notes */}
              <div>
                <label className="block font-semibold text-gov-ink mb-1">
                  {t("Official Administrative Notes / Justification")}
                </label>
                <input
                  type="text"
                  placeholder={t("e.g., Trade Office municipal corridor distribution adjustment")}
                  value={reassignNotes}
                  onChange={(e) => setReassignNotes(e.target.value)}
                  className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue text-xs"
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-gov-line flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gov-line bg-white hover:bg-gray-50 text-gov-ink font-semibold"
                >
                  {t("Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-gov-blue hover:bg-[#124b9e] text-white font-semibold flex items-center gap-1.5 shadow-sm"
                >
                  {submitting && <Loader2 size={13} className="animate-spin" />}
                  <span>{t("Save Designated Station")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StationAssignmentPage;
