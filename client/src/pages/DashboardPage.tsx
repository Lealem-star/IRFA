import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Droplets,
  Fuel,
  Gauge,
  Layers,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  loadOfflineRoster,
  loadPreservedOfflineRecordsSafe,
  PendingOfflineDispense,
  refreshStationOfflineRoster,
} from '../utils/offlineStationStore';
import { PreservedOfflineRecordsModal } from '../components/station/PreservedOfflineRecordsModal';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import api from '../services/api';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  currentEthiopian,
  ETHIOPIAN_MONTHS,
  ethiopianYearChoices,
  formatEthiopianDate,
  formatPeriod,
} from '../utils/ethiopianCalendar';
import {
  AgricultureDashboardData,
  DashboardData,
  StationDashboardData,
  SystemAdminDashboardData,
  TradeDashboardData,
} from '../types/dashboard';

const formatLiters = (val: number) => `${val.toLocaleString(undefined, { maximumFractionDigits: 1 })} L`;

export const DashboardPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();

  const currentPeriod = currentEthiopian();
  const [selectedMonth, setSelectedMonth] = useState<number>(currentPeriod.month);
  const [selectedYear, setSelectedYear] = useState<number>(currentPeriod.year);
  const yearChoices = ethiopianYearChoices(2, 0);

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params =
        user?.role === 'SYSTEM_ADMIN'
          ? undefined
          : { month: selectedMonth, year: selectedYear };
      const res = await api.get<DashboardData>('/dashboard/stats', { params });
      if (res.data.success) {
        setData(res.data);
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          t('Unable to load dashboard metrics. Please verify network and tap Refresh.')
      );
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, selectedYear, user?.role, t]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const showPeriodSelector = user?.role !== 'SYSTEM_ADMIN';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gov-ink">
            {t('Operational Dashboard')}
          </h1>
          <p className="text-xs text-gov-muted mt-0.5">
            {user?.role === 'STATION_ADMIN'
              ? `${user.fuelStation?.name || t('Assigned Fuel Station')} · ${formatPeriod(selectedMonth, selectedYear, language)}`
              : formatPeriod(selectedMonth, selectedYear, language)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showPeriodSelector && (
            <>
              <select
                aria-title={t('Month')}
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs bg-white border border-gov-line rounded-md text-gov-ink"
              >
                {ETHIOPIAN_MONTHS.map((m) => (
                  <option key={m.index} value={m.index}>
                    {language === 'am' ? m.am : m.en}
                  </option>
                ))}
              </select>
              <select
                aria-title={t('Year')}
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs bg-white border border-gov-line rounded-md text-gov-ink"
              >
                {yearChoices.map((y) => (
                  <option key={y} value={y}>
                    {y} EC
                  </option>
                ))}
              </select>
            </>
          )}
          <button
            onClick={fetchStats}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-gov-line rounded-md text-gov-ink hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {t('Refresh')}
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center py-20 bg-white border border-gov-line rounded-lg">
          <div className="w-7 h-7 border-2 border-gov-blue border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            onClick={fetchStats}
            className="px-3 py-1 text-xs font-medium bg-white border border-red-300 rounded hover:bg-red-50"
          >
            {t('Retry')}
          </button>
        </div>
      )}

      {/* Role Dashboards */}
      {!loading && !error && data?.role === 'agriculture' && (
        <AgricultureDashboardView data={data} t={t} navigate={navigate} />
      )}
      {!loading && !error && data?.role === 'trade' && (
        <TradeDashboardView data={data} t={t} navigate={navigate} />
      )}
      {!loading && !error && data?.role === 'station' && (
        <StationDashboardView
          data={data}
          t={t}
          isHistoricalPeriod={
            selectedMonth !== currentPeriod.month || selectedYear !== currentPeriod.year
          }
        />
      )}
      {!loading && !error && data?.role === 'sysadmin' && (
        <SystemAdminDashboardView data={data} t={t} />
      )}
    </div>
  );
};

/* ==================== AGRICULTURE OFFICE ==================== */
interface AgricultureUsageFarmerItem {
  id: string;
  farmerCode: string;
  fullName: string;
  subCityName: string;
  kebeleName: string;
  allocatedLiters: number;
  dispensedLiters: number;
  remainingLiters: number;
  utilizationPercentage: number;
  usageCategory: 'NOT_USED' | 'PARTIALLY_USED' | 'FULLY_USED';
}

const AgricultureDashboardView: React.FC<{
  data: AgricultureDashboardData;
  t: (k: string) => string;
  navigate: (path: string) => void;
}> = ({ data, t, navigate }) => {
  const { kpis, period } = data;
  const [modalCategory, setModalCategory] = useState<'ALL' | 'NOT_USED' | 'PARTIALLY_USED' | 'FULLY_USED' | null>(null);
  const [modalFarmers, setModalFarmers] = useState<AgricultureUsageFarmerItem[]>([]);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSearch, setModalSearch] = useState('');

  const openFarmerListModal = async (category: 'ALL' | 'NOT_USED' | 'PARTIALLY_USED' | 'FULLY_USED') => {
    setModalCategory(category);
    setModalSearch('');
    setModalLoading(true);
    setModalError(null);
    try {
      const res = await api.get('/dashboard/agriculture-farmers', {
        params: { category, month: period.month, year: period.year },
      });
      if (res.data?.success) {
        setModalFarmers(res.data.farmers || []);
      }
    } catch (err: any) {
      setModalError(err.response?.data?.message || t('Failed to load farmer list.'));
    } finally {
      setModalLoading(false);
    }
  };

  const filteredModalFarmers = modalFarmers.filter((f) => {
    const q = modalSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      f.fullName.toLowerCase().includes(q) ||
      f.farmerCode.toLowerCase().includes(q) ||
      f.subCityName.toLowerCase().includes(q) ||
      f.kebeleName.toLowerCase().includes(q)
    );
  });

  const modalTitle =
    modalCategory === 'NOT_USED'
      ? t('Farmers Not Used Fuel')
      : modalCategory === 'PARTIALLY_USED'
      ? t('Partially Used Allocation')
      : modalCategory === 'FULLY_USED'
      ? t('Fully Used Allocation')
      : t('Total Eligible Farmers');

  return (
    <div className="space-y-5">
      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          role="button"
          tabIndex={0}
          onClick={() => openFarmerListModal('ALL')}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openFarmerListModal('ALL')}
          className="cursor-pointer rounded-[13px] transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-gov-blue"
        >
          <StatCard
            title={t('Total Eligible Farmers')}
            value={kpis.totalEligibleFarmers.toLocaleString()}
            note={`${kpis.notUsedFarmers} ${t('not used')} · ${kpis.partiallyUsedFarmers} ${t('partial')} · ${kpis.fullyUsedFarmers} ${t('full')}`}
            icon={<Users size={18} />}
          />
        </div>
        <StatCard
          title={t('Total Allocated')}
          value={formatLiters(kpis.totalAllocatedLiters)}
          note={t('Current Ethiopian month')}
          icon={<Layers size={18} />}
        />
        <StatCard
          title={t('Successfully Dispensed')}
          value={formatLiters(kpis.totalDispensedLiters)}
          note={`${kpis.utilizationPercentage}% ${t('utilization')}`}
          icon={<Droplets size={18} />}
        />
        <StatCard
          title={t('Remaining Litres')}
          value={formatLiters(kpis.remainingLiters)}
          note={`${kpis.utilizationPercentage}% ${t('used')}`}
          icon={<Gauge size={18} />}
        />
      </div>

      {/* Farmer Usage Classification (Clickable to open modal list) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          role="button"
          tabIndex={0}
          onClick={() => openFarmerListModal('NOT_USED')}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openFarmerListModal('NOT_USED')}
          className="cursor-pointer rounded-[13px] transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-gov-blue"
        >
          <StatCard
            title={t('Farmers Not Used Fuel')}
            value={kpis.notUsedFarmers.toLocaleString()}
            note={`${t('Zero completed dispensing')} · ${t('Click to view list')}`}
            icon={<Users size={18} />}
          />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => openFarmerListModal('PARTIALLY_USED')}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openFarmerListModal('PARTIALLY_USED')}
          className="cursor-pointer rounded-[13px] transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-gov-blue"
        >
          <StatCard
            title={t('Partially Used Allocation')}
            value={kpis.partiallyUsedFarmers.toLocaleString()}
            note={`${t('Dispensed > 0 and < allocated')} · ${t('Click to view list')}`}
            icon={<Users size={18} />}
          />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => openFarmerListModal('FULLY_USED')}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openFarmerListModal('FULLY_USED')}
          className="cursor-pointer rounded-[13px] transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-gov-blue"
        >
          <StatCard
            title={t('Fully Used Allocation')}
            value={kpis.fullyUsedFarmers.toLocaleString()}
            note={`${t('Remaining allocation is zero')} · ${t('Click to view list')}`}
            icon={<CheckCircle2 size={18} />}
          />
        </div>
      </div>

      {modalCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ag-farmer-usage-modal-title"
            className="w-full max-w-3xl rounded-xl bg-white shadow-xl border border-gov-line overflow-hidden flex flex-col max-h-[85vh]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gov-line bg-slate-50">
              <div>
                <h2 id="ag-farmer-usage-modal-title" className="text-sm font-bold text-gov-ink">
                  {modalTitle} ({filteredModalFarmers.length})
                </h2>
                <p className="text-[11px] text-gov-muted mt-0.5">
                  {period.monthName} {period.year} EC
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalCategory(null)}
                aria-label={t('Close')}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-slate-800"
              >
                <X size={16} />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-gov-line bg-white">
              <div className="relative">
                <input
                  type="text"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder={t('Search by farmer name, code, Sub-City, or Kebele...')}
                  className="w-full pl-9 pr-3 py-2 border border-gov-line rounded-lg text-xs text-gov-ink focus:outline-none focus:border-gov-blue"
                />
                <Search size={14} className="absolute left-3 top-2.5 text-gov-muted" />
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              {modalLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-6 h-6 border-2 border-gov-blue border-t-transparent rounded-full animate-spin" />
                </div>
              ) : modalError ? (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {modalError}
                </div>
              ) : filteredModalFarmers.length === 0 ? (
                <p className="text-xs text-gov-muted py-10 text-center">
                  {t('No farmers match this category.')}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-gov-line text-left text-gov-muted">
                        <th className="py-2 pr-3">{t('Farmer ID')}</th>
                        <th className="py-2 pr-3">{t('Full Name')}</th>
                        <th className="py-2 pr-3">{t('Location')}</th>
                        <th className="py-2 pr-3 text-right">{t('Allocated')}</th>
                        <th className="py-2 pr-3 text-right">{t('Dispensed')}</th>
                        <th className="py-2 text-right">{t('Remaining')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredModalFarmers.map((f) => (
                        <tr
                          key={f.id}
                          onClick={() => navigate(`/farmers/${f.id}`)}
                          className="border-b border-slate-100 last:border-0 hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-2.5 pr-3 font-mono font-semibold text-gov-blue">{f.farmerCode}</td>
                          <td className="py-2.5 pr-3 font-medium text-gov-ink">{f.fullName}</td>
                          <td className="py-2.5 pr-3 text-gov-muted">
                            {f.subCityName} · {f.kebeleName}
                          </td>
                          <td className="py-2.5 pr-3 text-right">{formatLiters(f.allocatedLiters)}</td>
                          <td className="py-2.5 pr-3 text-right font-medium">{formatLiters(f.dispensedLiters)}</td>
                          <td className="py-2.5 text-right">{formatLiters(f.remainingLiters)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-gov-line bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setModalCategory(null)}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg border border-gov-line bg-white text-gov-ink hover:bg-slate-100"
              >
                {t('Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Daily Consumption Trend (L)')}</h2>
          {data.dailyTrend.every((d) => d.liters === 0) ? (
            <EmptyChart message={t('No completed dispensing recorded this month.')} />
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="liters" stroke="#1d4ed8" fill="#dbeafe" name={t('Litres')} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Monthly Consumption Trend (L)')}</h2>
          {data.monthlyTrend.every((m) => m.liters === 0) ? (
            <EmptyChart message={t('No completed dispensing recorded this year.')} />
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="liters" fill="#0f766e" radius={[4, 4, 0, 0]} name={t('Litres')} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Fuel Type & Sub-City */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Fuel Consumption by Type')}</h2>
          <div className="space-y-3">
            {data.fuelConsumptionByType.map((ft) => (
              <div key={ft.id} className="p-3 bg-slate-50 rounded-md border border-slate-200">
                <div className="flex justify-between text-xs font-medium text-gov-ink">
                  <span>{ft.name} ({ft.code})</span>
                  <span>{ft.utilizationPercentage}%</span>
                </div>
                <div className="mt-1.5 h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gov-blue rounded-full"
                    style={{ width: `${Math.min(100, ft.utilizationPercentage)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-[11px] text-gov-muted">
                  <span>{t('Dispensed')}: {formatLiters(ft.dispensedLiters)}</span>
                  <span>{t('Allocated')}: {formatLiters(ft.allocatedLiters)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Consumption by Sub-City')}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gov-line text-left text-gov-muted">
                  <th className="py-2">{t('Sub-City')}</th>
                  <th className="py-2 text-right">{t('Farmers')}</th>
                  <th className="py-2 text-right">{t('Allocated')}</th>
                  <th className="py-2 text-right">{t('Dispensed')}</th>
                </tr>
              </thead>
              <tbody>
                {data.consumptionBySubCity.map((sc) => (
                  <tr key={sc.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 font-medium text-gov-ink">{sc.name}</td>
                    <td className="py-2 text-right">{sc.farmersCount}</td>
                    <td className="py-2 text-right">{formatLiters(sc.allocatedLiters)}</td>
                    <td className="py-2 text-right font-medium">{formatLiters(sc.dispensedLiters)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Kebele Breakdown */}
      {data.consumptionByKebele.length > 0 && (
        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Top Kebeles by Consumption')}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gov-line text-left text-gov-muted">
                  <th className="py-2">{t('Kebele')}</th>
                  <th className="py-2">{t('Sub-City')}</th>
                  <th className="py-2 text-right">{t('Farmers')}</th>
                  <th className="py-2 text-right">{t('Allocated')}</th>
                  <th className="py-2 text-right">{t('Dispensed')}</th>
                </tr>
              </thead>
              <tbody>
                {data.consumptionByKebele.map((kb) => (
                  <tr key={kb.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 font-medium text-gov-ink">{kb.name}</td>
                    <td className="py-2 text-gov-muted">{kb.subCityName}</td>
                    <td className="py-2 text-right">{kb.farmersCount}</td>
                    <td className="py-2 text-right">{formatLiters(kb.allocatedLiters)}</td>
                    <td className="py-2 text-right font-medium">{formatLiters(kb.dispensedLiters)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== TRADE OFFICE ==================== */
const TradeDashboardView: React.FC<{
  data: TradeDashboardData;
  t: (k: string) => string;
  navigate: (path: string) => void;
}> = ({ data, t, navigate }) => {
  const { kpis } = data;
  return (
    <div className="space-y-5">
      {/* Primary Operational KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title={t('Monthly Allocated')}
          value={formatLiters(kpis.totalMonthlyAllocatedLiters)}
          note={t('Global farmer quota')}
          icon={<Layers size={18} />}
        />
        <StatCard
          title={t('Monthly Authorized')}
          value={formatLiters(kpis.totalMonthlyAuthorizedLiters)}
          note={t('Station authorizations')}
          icon={<Fuel size={18} />}
        />
        <StatCard
          title={t('Successfully Dispensed')}
          value={formatLiters(kpis.totalDispensedLiters)}
          note={`${kpis.overallUtilizationPercentage}% ${t('utilization')}`}
          icon={<Droplets size={18} />}
        />
        <StatCard
          title={t('Remaining Global Allocation')}
          value={formatLiters(kpis.remainingGlobalAllocation)}
          note={`${kpis.distinctFarmersServed} ${t('served')} · ${kpis.distinctFarmersNotServed} ${t('not served')}`}
          icon={<Gauge size={18} />}
        />
      </div>

      {/* Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Daily Dispensing Trend (L)')}</h2>
          {data.dailyTrend.every((d) => d.liters === 0) ? (
            <EmptyChart message={t('No completed dispensing recorded this month.')} />
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="liters" stroke="#1d4ed8" fill="#dbeafe" name={t('Litres')} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Monthly Dispensing Trend (L)')}</h2>
          {data.monthlyTrend.every((m) => m.liters === 0) ? (
            <EmptyChart message={t('No completed dispensing recorded this year.')} />
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="liters" fill="#0f766e" radius={[4, 4, 0, 0]} name={t('Litres')} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Fuel Type & Station Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Diesel & Benzene Breakdown')}</h2>
          <div className="space-y-3">
            {data.fuelTypeBreakdown.map((ft) => (
              <div key={ft.id} className="p-3 bg-slate-50 rounded-md border border-slate-200">
                <div className="flex justify-between text-xs font-medium text-gov-ink">
                  <span>{ft.name} ({ft.code})</span>
                  <span>{ft.utilizationPercentage}%</span>
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-2 text-[11px] text-gov-muted">
                  <span>{t('Allocated')}: {formatLiters(ft.allocatedLiters)}</span>
                  <span>{t('Authorized')}: {formatLiters(ft.authorizedLiters || 0)}</span>
                  <span>{t('Dispensed')}: {formatLiters(ft.dispensedLiters)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Distribution by Station')}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gov-line text-left text-gov-muted">
                  <th className="py-2">{t('Station')}</th>
                  <th className="py-2 text-right">{t('Farmers')}</th>
                  <th className="py-2 text-right">{t('Txns')}</th>
                  <th className="py-2 text-right">{t('Dispensed')}</th>
                </tr>
              </thead>
              <tbody>
                {data.distributionByStation.map((st) => (
                  <tr key={st.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 font-medium text-gov-ink">
                      {st.name}
                      {!st.isActive && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-gov-muted">
                          {t('Inactive')}
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right">{st.farmersServed}</td>
                    <td className="py-2 text-right">{st.transactionsCount}</td>
                    <td className="py-2 text-right font-medium">{formatLiters(st.dispensedLiters)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Sub-City Distribution */}
      <div className="bg-white border border-gov-line rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Distribution by Sub-City')}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gov-line text-left text-gov-muted">
                <th className="py-2">{t('Sub-City')}</th>
                <th className="py-2 text-right">{t('Farmers Served')}</th>
                <th className="py-2 text-right">{t('Dispensed')}</th>
              </tr>
            </thead>
            <tbody>
              {data.distributionBySubCity.map((sc) => (
                <tr key={sc.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 font-medium text-gov-ink">{sc.name}</td>
                  <td className="py-2 text-right">{sc.farmersCount}</td>
                  <td className="py-2 text-right font-medium">{formatLiters(sc.dispensedLiters)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Secondary Workflow Section */}
      <div className="bg-white border border-gov-line rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-semibold text-gov-ink">{t('Request Review (Secondary Workflow)')}</h2>
            <p className="text-[11px] text-gov-muted">
              {data.secondaryWorkflow.pendingRequestsCount} {t('pending')} · {data.secondaryWorkflow.approvedRequestsCount} {t('approved')}
            </p>
          </div>
          <button
            onClick={() => navigate('/trade/requests')}
            className="inline-flex items-center gap-1 text-xs font-medium text-gov-blue hover:underline"
          >
            {t('Open Requests')} <ArrowRight size={14} />
          </button>
        </div>
        {data.secondaryWorkflow.recentRequests.length === 0 ? (
          <p className="text-xs text-gov-muted py-4 text-center">{t('No recent requests.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gov-line text-left text-gov-muted">
                  <th className="py-2">{t('Request #')}</th>
                  <th className="py-2">{t('Status')}</th>
                  <th className="py-2 text-right">{t('Requested')}</th>
                  <th className="py-2 text-right">{t('Approved')}</th>
                </tr>
              </thead>
              <tbody>
                {data.secondaryWorkflow.recentRequests.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 font-mono">{r.requestNumber}</td>
                    <td className="py-2"><StatusBadge status={r.status} /></td>
                    <td className="py-2 text-right">{formatLiters(r.totalLitersRequested)}</td>
                    <td className="py-2 text-right">{formatLiters(r.totalLitersApproved)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== STATION REPRESENTATIVE ==================== */
const StationDashboardView: React.FC<{
  data: StationDashboardData;
  t: (k: string) => string;
  isHistoricalPeriod: boolean;
}> = ({ data, t, isHistoricalPeriod }) => {
  const { kpis } = data;
  const stationId = data.station.id;
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);
  const [cachedCount, setCachedCount] = useState<number>(0);
  const [preservedRecords, setPreservedRecords] = useState<PendingOfflineDispense[]>([]);
  const [preservedStorageError, setPreservedStorageError] = useState<string | null>(null);
  const [isPreservedModalOpen, setIsPreservedModalOpen] = useState<boolean>(false);
  const [syncBusy, setSyncBusy] = useState<boolean>(false);

  const refreshOfflineState = useCallback(async () => {
    const [roster, preserved] = await Promise.all([
      loadOfflineRoster(stationId),
      loadPreservedOfflineRecordsSafe(stationId),
    ]);
    setCachedCount(roster?.items?.length || 0);
    setPreservedRecords(preserved.records);
    setPreservedStorageError(preserved.storageError);
  }, [stationId]);

  useEffect(() => {
    refreshOfflineState();
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshOfflineState]);

  const handleCacheAndSync = async () => {
    if (!navigator.onLine || syncBusy) return;
    setSyncBusy(true);
    try {
      await refreshStationOfflineRoster(stationId);
      await refreshOfflineState();
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Offline Mode & Cache Status Bar */}
      <div className="bg-white border border-gov-line rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-semibold ${
              isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
            }`}
          >
            {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
            {isOnline ? t('Online') : t('Offline (Dispensing Disabled)')}
          </span>
          <span className="text-gov-muted">
            {cachedCount} {t('cached farmers')}
            {preservedRecords.length > 0
              ? ` · ${preservedRecords.length} ${t('preserved offline record(s)')}`
              : ''}
            {preservedStorageError ? ` · ${t('Storage warning')}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {(preservedRecords.length > 0 || preservedStorageError) && (
            <button
              type="button"
              onClick={() => setIsPreservedModalOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold border border-amber-300 bg-amber-50 rounded-md text-amber-900 hover:bg-amber-100"
            >
              {t('View Preserved Records')}
            </button>
          )}
          <button
            type="button"
            onClick={handleCacheAndSync}
            disabled={!isOnline || syncBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-gov-line rounded-md text-gov-ink hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={12} className={syncBusy ? 'animate-spin' : ''} />
            {syncBusy ? t('Updating...') : t('Update Offline Cache')}
          </button>
        </div>
      </div>

      <PreservedOfflineRecordsModal
        isOpen={isPreservedModalOpen}
        onClose={() => setIsPreservedModalOpen(false)}
        records={preservedRecords}
        storageError={preservedStorageError}
        stationName={data.station.name}
        stationId={stationId}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard
          title={t("Today's Dispensed")}
          value={formatLiters(kpis.todayDispensedLiters)}
          note={`${kpis.farmersServedToday} ${t('farmers served today')}`}
          icon={<Droplets size={18} />}
        />
        <StatCard
          title={isHistoricalPeriod ? t('Selected Month Dispensed') : t('Month-to-Date Dispensed')}
          value={formatLiters(kpis.monthToDateDispensedLiters)}
          note={`${kpis.farmersServedThisMonth} ${t('farmers served this month')}`}
          icon={<Fuel size={18} />}
        />
      </div>

      {/* Diesel & Benzene Breakdown */}
      <div className="bg-white border border-gov-line rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Diesel & Benzene Breakdown (This Month)')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {data.fuelTypeBreakdown.map((ft) => (
            <div key={ft.id} className="p-3 bg-slate-50 rounded-md border border-slate-200 flex justify-between items-center">
              <span className="text-xs font-medium text-gov-ink">{ft.name} ({ft.code})</span>
              <span className="text-sm font-bold text-gov-ink">{formatLiters(ft.dispensedLiters)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Successful Transactions */}
      <div className="bg-white border border-gov-line rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Recent Successful Transactions')}</h2>
        {data.recentTransactions.length === 0 ? (
          <p className="text-xs text-gov-muted py-6 text-center">{t('No completed transactions yet.')}</p>
        ) : (
          <div className="space-y-2">
            {data.recentTransactions.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
                <div>
                  <p className="font-medium text-gov-ink">{tx.farmerCode} · {tx.fuelTypeName}</p>
                  <p className="text-[11px] text-gov-muted">{formatEthiopianDate(tx.dispensedAt, true)}</p>
                </div>
                <span className="font-semibold text-gov-ink">{formatLiters(tx.litersDispensed)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== SYSTEM ADMIN ==================== */
const SystemAdminDashboardView: React.FC<{
  data: SystemAdminDashboardData;
  t: (k: string) => string;
}> = ({ data, t }) => {
  const { kpis, systemHealth } = data;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title={t('Total Users')}
          value={kpis.totalUsers.toLocaleString()}
          note={`${kpis.activeUsers} ${t('active')} · ${kpis.inactiveUsers} ${t('inactive')}`}
          icon={<Users size={18} />}
        />
        <StatCard
          title={t('Active Fuel Stations')}
          value={kpis.activeFuelStations.toLocaleString()}
          note={`${kpis.totalFuelStations} ${t('total stations')}`}
          icon={<Building2 size={18} />}
        />
        <StatCard
          title={t('System Health')}
          value={systemHealth.status}
          note={`${t('DB')}: ${systemHealth.database} · ${systemHealth.memoryUsageMb} MB`}
          icon={<ShieldCheck size={18} />}
        />
        <StatCard
          title={t('Server Uptime')}
          value={`${Math.floor(systemHealth.uptimeSeconds / 60)}m`}
          note={formatEthiopianDate(systemHealth.timestamp, true)}
          icon={<Gauge size={18} />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Users by Role */}
        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('User Distribution by Role')}</h2>
          <div className="space-y-2">
            {data.usersByRole.map((r) => (
              <div key={r.role} className="flex items-center justify-between p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
                <span className="font-medium text-gov-ink">{r.role}</span>
                <span className="font-bold text-gov-ink">{r.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Successful Logins */}
        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Recent Successful Logins')}</h2>
          {data.recentSuccessfulLogins.length === 0 ? (
            <p className="text-xs text-gov-muted py-4 text-center">{t('No recent login activity.')}</p>
          ) : (
            <div className="space-y-2">
              {data.recentSuccessfulLogins.map((l) => (
                <div key={l.id} className="flex items-center justify-between p-2 bg-slate-50 rounded border border-slate-200 text-xs">
                  <div>
                    <p className="font-medium text-gov-ink">{l.actorName}</p>
                    <p className="text-[11px] text-gov-muted">{l.actorRole || '—'}</p>
                  </div>
                  <span className="text-[11px] text-gov-muted">{formatEthiopianDate(l.createdAt, true)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Audit / Security Activity */}
        <div className="bg-white border border-gov-line rounded-lg p-4">
          <h2 className="text-sm font-semibold text-gov-ink mb-3">{t('Audit & Security Activity')}</h2>
          {data.auditSecurityActivity.length === 0 ? (
            <p className="text-xs text-gov-muted py-4 text-center">{t('No recent audit events.')}</p>
          ) : (
            <div className="space-y-2">
              {data.auditSecurityActivity.map((a) => (
                <div key={a.id} className="flex items-center justify-between p-2 bg-slate-50 rounded border border-slate-200 text-xs">
                  <div>
                    <p className="font-medium text-gov-ink">{a.action}</p>
                    <p className="text-[11px] text-gov-muted">{a.actorName} · {a.entityType}</p>
                  </div>
                  <span className="text-[11px] text-gov-muted">{formatEthiopianDate(a.createdAt, true)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const EmptyChart: React.FC<{ message: string }> = ({ message }) => (
  <div className="h-60 flex items-center justify-center text-xs text-gov-muted bg-slate-50 rounded border border-dashed border-slate-200">
    {message}
  </div>
);
