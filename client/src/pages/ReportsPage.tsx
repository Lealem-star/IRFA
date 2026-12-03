import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Download,
  RefreshCw,
  Layers,
  Building2,
  UserCheck,
  AlertTriangle,
  FileText,
  CheckCircle2,
  ChevronRight,
  Search,
  Fuel,
  MapPin,
  Clock,
  AlertCircle,
  Building,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { StatusBadge } from '../components/common/StatusBadge';
import { ETHIOPIAN_MONTHS, currentEthiopian, ethiopianYearChoices, formatPeriod } from '../utils/ethiopianCalendar';
import { downloadExcel } from '../utils/excel';

const openingPeriod = currentEthiopian();

export const ReportsPage: React.FC = () => {
  const { user } = useAuth();
  const [reportType, setReportType] = useState<'overview' | 'monthly-performance' | 'agriculture' | 'trade' | 'station'>(() => {
    if (user?.role === 'TRADE_OFFICE') return 'monthly-performance';
    if (user?.role === 'STATION_ADMIN') return 'station';
    return 'overview';
  });

  // Keep reportType synced if user loads asynchronously
  useEffect(() => {
    if (!user) return;
    if (user.role === 'TRADE_OFFICE' && reportType === 'overview') {
      setReportType('monthly-performance');
    } else if (user.role === 'STATION_ADMIN' && reportType !== 'station') {
      setReportType('station');
    }
  }, [user?.role]);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [periodMonth, setPeriodMonth] = useState(openingPeriod.month);
  const [periodYear, setPeriodYear] = useState(openingPeriod.year);
  const [exporting, setExporting] = useState(false);

  // Monthly Performance State
  const [performanceData, setPerformanceData] = useState<any[]>([]);
  const [selectedDrilldownPeriod, setSelectedDrilldownPeriod] = useState<{ year: number; month: number } | null>(null);
  const [drilldownData, setDrilldownData] = useState<any>(null);
  const [drilldownLoading, setDrilldownLoading] = useState(false);
  const [drilldownSearch, setDrilldownSearch] = useState('');
  const [drilldownStatusFilter, setDrilldownStatusFilter] = useState<'ALL' | 'COMPLETED' | 'PARTIAL' | 'NOT_COLLECTED'>('ALL');

  const loadDrilldown = async (year: number, month: number) => {
    setSelectedDrilldownPeriod({ year, month });
    setDrilldownLoading(true);
    try {
      const res = await api.get(`/reports/monthly-performance/${year}/${month}`);
      if (res.data.success) {
        setDrilldownData(res.data);
      }
    } catch (err) {
      console.error('Failed to load monthly drilldown', err);
    } finally {
      setDrilldownLoading(false);
    }
  };

  const fetchReports = async () => {
    if (!user) return;
    if (user.role === 'STATION_ADMIN' && reportType !== 'station') return;
    if (user.role === 'TRADE_OFFICE' && (reportType === 'overview' || reportType === 'agriculture')) return;
    setLoading(true);
    try {
      if (reportType === 'monthly-performance') {
        const perfRes = await api.get('/reports/monthly-performance', { params: { year: periodYear } });
        if (perfRes.data.success) {
          setPerformanceData(perfRes.data.data);
          if (perfRes.data.data.length > 0) {
            const current = perfRes.data.data.find((d: any) => d.month === periodMonth) || perfRes.data.data[0];
            loadDrilldown(current.year, current.month);
          }
        }
      } else {
        let endpoint = '/reports/overview';
        const params: any = { periodMonth, periodYear };

        if (reportType === 'agriculture') {
          endpoint = '/reports/agriculture';
        } else if (reportType === 'trade') {
          endpoint = '/reports/trade';
        } else if (reportType === 'station') {
          endpoint = '/reports/station';
          const stId = user?.fuelStationId || user?.fuelStation?.id;
          if (user?.role === 'STATION_ADMIN' && stId) {
            params.stationId = stId;
          }
        }

        const res = await api.get(endpoint, { params });
        if (res.data.success) {
          setData(res.data);
        }
      }
    } catch (err) {
      console.error('Failed to load reports', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [reportType, periodMonth, periodYear, user?.role]);

  const exportReportCsv = async () => {
    setExporting(true);
    try {
      if (reportType === 'monthly-performance' && drilldownData?.farmers) {
        const headers = ['Farmer Code', 'Full Name', 'Phone', 'Sub-City', 'Kebele', 'Fuel Type', 'Requested (L)', 'Dispensed (L)', 'Remaining (L)', 'Status', 'Station'];
        const rows = drilldownData.farmers.map((f: any) => [
          f.farmerCode,
          f.fullName,
          f.phone || '',
          f.subCityName,
          f.kebeleName,
          f.fuelTypeName,
          f.requestedLiters,
          f.dispensedLiters,
          f.remainingLiters,
          f.collectionStatus,
          f.stationName,
        ]);
        const period = selectedDrilldownPeriod
          ? formatPeriod(selectedDrilldownPeriod.month, selectedDrilldownPeriod.year)
          : 'period';
        downloadExcel(`irfa_monthly_performance_${period.replace(/\s+/g, '_')}.xlsx`, 'Performance', [headers, ...rows]);
        setExporting(false);
        return;
      }

      const params: any = { type: reportType, periodMonth, periodYear };
      const stId = user?.fuelStationId || user?.fuelStation?.id;
      if (reportType === 'station' && user?.role === 'STATION_ADMIN' && stId) {
        params.stationId = stId;
      }
      const response = await api.get('/reports/export', {
        params,
        responseType: 'blob',
      });

      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `irfa_${reportType}_report_${formatPeriod(periodMonth, periodYear).replace(/\s+/g, '_')}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export Excel report', err);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gov-ink mb-1 flex items-center gap-2">
            <FileText size={24} className="text-gov-blue" />
            <span>Departmental Reports & Distribution Monitoring</span>
          </h1>
          <p className="text-xs text-gov-muted">
            Audited statistics for Bahir Dar City Administration Agriculture & Trade fuel authorization program
          </p>
        </div>

        <button
          onClick={exportReportCsv}
          disabled={exporting || loading}
          className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-50"
        >
          <Download size={14} className="text-gov-muted" />
          <span>{exporting ? 'Exporting...' : `Export ${reportType.toUpperCase()} Excel`}</span>
        </button>
      </div>

      {/* Report Selection Tabs */}
      <div className="flex border-b border-gov-line gap-2 overflow-x-auto text-xs">
        {/* Overview: shown to Agriculture & System Admin only */}
        {user?.role !== 'TRADE_OFFICE' && user?.role !== 'STATION_ADMIN' && (
          <button
            onClick={() => setReportType('overview')}
            className={`pb-2.5 px-3 font-semibold transition-colors border-b-2 whitespace-nowrap ${
              reportType === 'overview'
                ? 'border-gov-blue text-gov-blue'
                : 'border-transparent text-gov-muted hover:text-gov-ink'
            }`}
          >
            Overview & Quotas
          </button>
        )}

        {/* Monthly Distribution: shown to Agriculture, Trade, System Admin */}
        {user?.role !== 'STATION_ADMIN' && (
          <button
            onClick={() => setReportType('monthly-performance')}
            className={`pb-2.5 px-3 font-semibold transition-colors border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
              reportType === 'monthly-performance'
              ? 'border-gov-blue text-gov-blue'
              : 'border-transparent text-gov-muted hover:text-gov-ink'
          }`}
        >
          <Fuel size={14} />
          <span>Monthly Distribution Report (ወርሃዊ የነዳጅ ስርጭት)</span>
        </button>
        )}

        {/* Agriculture tab: shown to Agriculture & System Admin only */}
        {(user?.role === 'AGRICULTURE_OFFICE' || user?.role === 'SYSTEM_ADMIN') && (
          <button
            onClick={() => setReportType('agriculture')}
            className={`pb-2.5 px-3 font-semibold transition-colors border-b-2 whitespace-nowrap ${
              reportType === 'agriculture'
                ? 'border-gov-blue text-gov-blue'
                : 'border-transparent text-gov-muted hover:text-gov-ink'
            }`}
          >
            Agriculture & Farmer Registry
          </button>
        )}

        {/* Trade tab: shown to Trade & System Admin only */}
        {(user?.role === 'TRADE_OFFICE' || user?.role === 'SYSTEM_ADMIN') && (
          <button
            onClick={() => setReportType('trade')}
            className={`pb-2.5 px-3 font-semibold transition-colors border-b-2 whitespace-nowrap ${
              reportType === 'trade'
                ? 'border-gov-blue text-gov-blue'
                : 'border-transparent text-gov-muted hover:text-gov-ink'
            }`}
          >
            Trade Quotas & Stations
          </button>
        )}

        {/* Station tab: shown to Station Admin, Trade, System Admin */}
        {(user?.role === 'STATION_ADMIN' || user?.role === 'TRADE_OFFICE' || user?.role === 'SYSTEM_ADMIN') && (
          <button
            onClick={() => setReportType('station')}
            className={`pb-2.5 px-3 font-semibold transition-colors border-b-2 whitespace-nowrap ${
              reportType === 'station'
                ? 'border-gov-blue text-gov-blue'
                : 'border-transparent text-gov-muted hover:text-gov-ink'
            }`}
          >
            Station Dispensing & Logs
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-gov-line rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-gov-ink">Reporting Period:</span>
          <select
            value={periodMonth}
            onChange={(e) => setPeriodMonth(parseInt(e.target.value))}
            className="border border-gov-line rounded-lg px-3 py-1.5 bg-white text-xs text-gov-ink focus:outline-none"
          >
            {ETHIOPIAN_MONTHS.map((m) => (
              <option key={m.index} value={m.index}>
                {m.en} ({m.am})
              </option>
            ))}
          </select>
          <select
            value={periodYear}
            onChange={(e) => setPeriodYear(parseInt(e.target.value))}
            className="border border-gov-line rounded-lg px-3 py-1.5 bg-white text-xs text-gov-ink focus:outline-none"
          >
            {ethiopianYearChoices().map((year) => (
              <option key={year} value={year}>
                {year} ዓ.ም.
              </option>
            ))}
          </select>
        </div>

        <button onClick={fetchReports} className="p-1.5 text-gov-muted hover:text-gov-ink">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* ================= REPORT TYPE: MONTHLY PERFORMANCE ================= */}
      {reportType === 'monthly-performance' && (
        <div className="space-y-6">
          {/* Executive Overview Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-gov-line rounded-xl p-4 shadow-sm text-center">
              <span className="text-[10px] font-bold text-gov-muted uppercase tracking-wider block">Total Fuel Requested</span>
              <div className="text-xl font-black text-gov-blue mt-1">
                {performanceData.reduce((acc, p) => acc + (p.requestedLiters || 0), 0).toLocaleString()} <span className="text-xs">L</span>
              </div>
              <span className="text-[10px] text-slate-500 font-medium">Authorized demand across {performanceData.length} month(s)</span>
            </div>

            <div className="bg-white border border-gov-line rounded-xl p-4 shadow-sm text-center">
              <span className="text-[10px] font-bold text-gov-muted uppercase tracking-wider block">Total Fuel Dispensed</span>
              <div className="text-xl font-black text-emerald-700 mt-1">
                {performanceData.reduce((acc, p) => acc + (p.dispensedLiters || 0), 0).toLocaleString()} <span className="text-xs">L</span>
              </div>
              <span className="text-[10px] text-emerald-600 font-medium">Verified pump transactions</span>
            </div>

            <div className="bg-white border border-gov-line rounded-xl p-4 shadow-sm text-center">
              <span className="text-[10px] font-bold text-gov-muted uppercase tracking-wider block">Remaining Unused Fuel</span>
              <div className="text-xl font-black text-amber-700 mt-1">
                {performanceData.reduce((acc, p) => acc + (p.remainingLiters || 0), 0).toLocaleString()} <span className="text-xs">L</span>
              </div>
              <span className="text-[10px] text-rose-600 font-bold">Strict zero carryover (expired)</span>
            </div>

            <div className="bg-white border border-gov-line rounded-xl p-4 shadow-sm text-center">
              <span className="text-[10px] font-bold text-gov-muted uppercase tracking-wider block">Beneficiary Farmers</span>
              <div className="text-xl font-black text-slate-900 mt-1">
                {drilldownData?.summary?.totalFarmers || performanceData[0]?.totalFarmers || 0}
              </div>
              <span className="text-[10px] text-gov-blue font-medium">Registered irrigators</span>
            </div>
          </div>

          {/* Zero Carryover Policy Reminder Banner */}
          <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-gov-blue shrink-0" />
              <div>
                <span className="font-bold">Government Policy:</span> Unused fuel quotas expire at the end of each Ethiopian month. Strict zero rollover is enforced; remaining liters cannot be carried over into subsequent months.
              </div>
            </div>
            <span className="text-[10px] font-mono bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded">ZERO_CARRYOVER</span>
          </div>

          {/* Monthly Performance Table */}
          <div className="bg-white border border-gov-line rounded-xl overflow-hidden shadow-sm space-y-3 p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gov-line pb-3">
              <div>
                <h3 className="text-sm font-bold text-gov-ink flex items-center gap-2">
                  <Fuel size={16} className="text-gov-blue" />
                  <span>Monthly Fuel Allocation & Collection Tracking</span>
                </h3>
                <p className="text-[11px] text-gov-muted">
                  Overview of requested fuel, actual dispensing, unconsumed volumes, and farmer collection progress.
                </p>
              </div>
              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                Year: {periodYear}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gov-line font-bold text-[10px] text-gov-muted uppercase tracking-wider">
                    <th className="p-3">Month</th>
                    <th className="p-3 text-center">Total Farmers</th>
                    <th className="p-3 text-right">Requested Fuel</th>
                    <th className="p-3 text-right">Dispensed Fuel</th>
                    <th className="p-3 text-right">Unused Fuel</th>
                    <th className="p-3 text-center">Farmers Completed</th>
                    <th className="p-3 text-center">Farmers Partial</th>
                    <th className="p-3 text-center">Farmers Not Collected</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {performanceData.map((row) => {
                    const isSelected = selectedDrilldownPeriod?.month === row.month && selectedDrilldownPeriod?.year === row.year;
                    return (
                      <tr
                        key={`${row.year}-${row.month}`}
                        onClick={() => loadDrilldown(row.year, row.month)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/70 border-l-4 border-l-gov-blue' : 'hover:bg-gray-50/80'
                        }`}
                      >
                        <td className="p-3 font-bold text-gov-ink">
                          <div className="flex items-center gap-2">
                            <span>{row.monthLabel}</span>
                            {isSelected && (
                              <span className="text-[9px] bg-gov-blue text-white px-1.5 py-0.2 rounded font-bold">
                                ACTIVE DRILLDOWN
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-center font-bold text-slate-800">{row.totalFarmers}</td>
                        <td className="p-3 text-right font-mono font-bold text-gov-blue">
                          {Number(row.requestedLiters).toLocaleString()} L
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-700">
                          {Number(row.dispensedLiters).toLocaleString()} L
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-amber-700">
                          {Number(row.remainingLiters).toLocaleString()} L
                        </td>
                        <td className="p-3 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            {row.completedFarmers}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            {row.partialFarmers}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {row.notCollectedFarmers}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              loadDrilldown(row.year, row.month);
                            }}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ml-auto ${
                              isSelected
                                ? 'bg-gov-blue text-white shadow-2xs'
                                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            <span>Drilldown</span>
                            <ChevronRight size={12} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {performanceData.length === 0 && !loading && (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-400 text-xs">
                        No monthly fuel performance records found for {periodYear}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Drilldown Section: Administrative Hierarchy & Individual Farmer Roster */}
          {selectedDrilldownPeriod && (
            <div className="bg-white border border-gov-line rounded-xl p-4 sm:p-5 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-gov-line pb-4">
                <div>
                  <h3 className="text-base font-bold text-gov-ink flex items-center gap-2">
                    <Building size={18} className="text-gov-blue" />
                    <span>Monthly Drilldown: {drilldownData?.period?.monthLabel || `${selectedDrilldownPeriod.month}/${selectedDrilldownPeriod.year}`}</span>
                  </h3>
                  <p className="text-[11px] text-gov-muted">
                    Sub-city and Kebele breakdown with individual beneficiary farmer dispensing statuses.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[10px] text-slate-500 font-bold uppercase">Period Collection Rate</div>
                    <div className="text-base font-black text-emerald-700">
                      {drilldownData?.summary?.completionRate || 0}% Completed
                    </div>
                  </div>
                </div>
              </div>

              {drilldownLoading ? (
                <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                  <RefreshCw size={24} className="animate-spin text-gov-blue" />
                  <span>Loading monthly performance drilldown data...</span>
                </div>
              ) : (
                <>
                  {/* Sub-City & Kebele Breakdown */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 size={14} className="text-gov-blue" />
                      <span>Administrative Breakdown (Sub-City → Kebele)</span>
                    </h4>

                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 font-bold text-[10px] text-slate-500 uppercase tracking-wider">
                            <th className="p-2.5">Sub-City</th>
                            <th className="p-2.5">Kebele</th>
                            <th className="p-2.5 text-center">Farmers</th>
                            <th className="p-2.5 text-right">Requested (L)</th>
                            <th className="p-2.5 text-right">Dispensed (L)</th>
                            <th className="p-2.5 text-right">Remaining (L)</th>
                            <th className="p-2.5 text-center">Collection Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {drilldownData?.subCities?.flatMap((sc: any) =>
                            sc.kebeles.map((kb: any) => (
                              <tr key={`${sc.subCityId}-${kb.kebeleId}`} className="hover:bg-slate-50/70">
                                <td className="p-2.5 font-bold text-slate-800">{sc.subCityName}</td>
                                <td className="p-2.5 font-semibold text-slate-700">{kb.kebeleName}</td>
                                <td className="p-2.5 text-center font-bold text-gov-blue">{kb.totalFarmers}</td>
                                <td className="p-2.5 text-right font-mono text-slate-700">
                                  {Number(kb.requestedLiters).toLocaleString()} L
                                </td>
                                <td className="p-2.5 text-right font-mono font-bold text-emerald-700">
                                  {Number(kb.dispensedLiters).toLocaleString()} L
                                </td>
                                <td className="p-2.5 text-right font-mono text-amber-700">
                                  {Number(kb.remainingLiters).toLocaleString()} L
                                </td>
                                <td className="p-2.5 text-center">
                                  <div className="flex items-center justify-center gap-1 text-[10px]">
                                    <span className="text-emerald-700 font-bold">{kb.completedFarmers} done</span>
                                    <span>·</span>
                                    <span className="text-amber-700 font-medium">{kb.partialFarmers} partial</span>
                                    <span>·</span>
                                    <span className="text-slate-500">{kb.notCollectedFarmers} none</span>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                          {(!drilldownData?.subCities || drilldownData.subCities.length === 0) && (
                            <tr>
                              <td colSpan={7} className="p-6 text-center text-slate-400 text-xs">
                                No administrative breakdown records available for this month.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Individual Farmer Roster & Status */}
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Users size={14} className="text-gov-blue" />
                        <span>Individual Farmer Collection Details ({drilldownData?.farmers?.length || 0})</span>
                      </h4>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <div className="relative w-full sm:w-64">
                          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Search farmer name, code, kebele..."
                            value={drilldownSearch}
                            onChange={(e) => setDrilldownSearch(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-gov-blue"
                          />
                        </div>

                        <select
                          value={drilldownStatusFilter}
                          onChange={(e) => setDrilldownStatusFilter(e.target.value as any)}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none font-medium text-slate-700"
                        >
                          <option value="ALL">All Statuses</option>
                          <option value="COMPLETED">Completed Only</option>
                          <option value="PARTIAL">Partially Collected</option>
                          <option value="NOT_COLLECTED">Not Collected</option>
                        </select>
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white max-h-72 overflow-y-auto shadow-2xs">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 font-bold text-[10px] text-slate-500 uppercase tracking-wider sticky top-0">
                            <th className="p-2.5">Farmer Code</th>
                            <th className="p-2.5">Full Name & Phone</th>
                            <th className="p-2.5">Sub-City & Kebele</th>
                            <th className="p-2.5">Fuel Type</th>
                            <th className="p-2.5 text-right">Quota (L)</th>
                            <th className="p-2.5 text-right">Dispensed (L)</th>
                            <th className="p-2.5 text-right">Unused (L)</th>
                            <th className="p-2.5 text-center">Status</th>
                            <th className="p-2.5">Assigned Station</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {drilldownData?.farmers
                            ?.filter((f: any) => {
                              if (drilldownStatusFilter !== 'ALL' && f.collectionStatus !== drilldownStatusFilter) return false;
                              if (drilldownSearch.trim()) {
                                const q = drilldownSearch.toLowerCase();
                                return (
                                  f.fullName.toLowerCase().includes(q) ||
                                  f.farmerCode.toLowerCase().includes(q) ||
                                  f.kebeleName.toLowerCase().includes(q) ||
                                  f.subCityName.toLowerCase().includes(q)
                                );
                              }
                              return true;
                            })
                            .map((f: any) => {
                              const isBenzene = f.fuelTypeName?.toLowerCase().includes('benz');
                              return (
                                <tr key={f.farmerId} className="hover:bg-slate-50/70">
                                  <td className="p-2.5 font-mono font-bold text-slate-800">{f.farmerCode}</td>
                                  <td className="p-2.5 font-semibold text-slate-900">
                                    <div>{f.fullName}</div>
                                    {f.phone && <div className="text-[10px] text-slate-400 font-normal">{f.phone}</div>}
                                  </td>
                                  <td className="p-2.5 text-slate-600">
                                    {f.subCityName} · {f.kebeleName}
                                  </td>
                                  <td className="p-2.5">
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                        isBenzene ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-blue-900'
                                      }`}
                                    >
                                      {f.fuelTypeName}
                                    </span>
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-slate-700">
                                    {Number(f.authorizedLiters).toLocaleString()} L
                                  </td>
                                  <td className="p-2.5 text-right font-mono font-bold text-emerald-700">
                                    {Number(f.dispensedLiters).toLocaleString()} L
                                  </td>
                                  <td className="p-2.5 text-right font-mono font-bold text-amber-700">
                                    {Number(f.remainingLiters).toLocaleString()} L
                                  </td>
                                  <td className="p-2.5 text-center">
                                    {f.collectionStatus === 'COMPLETED' ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center justify-center gap-1">
                                        <CheckCircle2 size={10} /> Completed
                                      </span>
                                    ) : f.collectionStatus === 'PARTIAL' ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 flex items-center justify-center gap-1">
                                        <Clock size={10} /> Partial
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-300 flex items-center justify-center gap-1">
                                        <AlertCircle size={10} /> Not Collected
                                      </span>
                                    )}
                                  </td>
                                  <td className="p-2.5 text-slate-600 font-medium">
                                    <div className="flex items-center gap-1">
                                      <MapPin size={10} className="text-gov-blue" />
                                      <span>{f.stationName}</span>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= REPORT TYPE: OVERVIEW ================= */}
      {reportType === 'overview' && (
        <div className="space-y-6">
          {/* Section 1: Quota Allocation vs Dispensing Consumption */}
          <div className="bg-white border border-gov-line rounded-xl p-5 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-gov-ink uppercase tracking-wider flex items-center gap-2">
              <Layers size={16} className="text-gov-blue" />
              <span>Monthly Quota vs Actual Fuel Consumption</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data?.fuelSummary?.map((fuel: any, idx: number) => (
                <div key={idx} className="p-4 rounded-xl bg-gray-50 border border-gov-line space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-gov-ink text-sm">{fuel.fuelType}</span>
                    <span className="font-mono text-gov-blue font-bold">{fuel.usageRate}% Dispensed</span>
                  </div>
                  <div className="flex justify-between text-gov-muted">
                    <span>Allocated: <b>{fuel.totalAllocated.toLocaleString()} L</b></span>
                    <span>Consumed: <b>{fuel.totalUsed.toLocaleString()} L</b></span>
                    <span>Remaining: <b className="text-gov-ink">{fuel.totalRemaining.toLocaleString()} L</b></span>
                  </div>
                  <div className="h-2 rounded-full bg-[#edf1f7] overflow-hidden">
                    <div
                      className="h-full bg-gov-blue rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, fuel.usageRate || 0)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 1.5: Unconsumed Fuel Monitoring (Strict Zero Rollover Rule) */}
          <div className="bg-white border border-gov-line rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <h3 className="text-xs font-bold text-gov-ink uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-600" />
                <span>Unconsumed Fuel Monitoring & Carryover Audit</span>
              </h3>
              <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full font-bold">
                Zero Rollover Policy Enforced
              </span>
            </div>

            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
              <b>Statutory Policy Note:</b> Unconsumed fuel quotas expire at the end of each Ethiopian month. Unused fuel does <b>NOT</b> carry over or roll into subsequent monthly allocations. Each month begins with a clean allocation based strictly on authoritative farm and pump verification.
            </div>

            {data?.unconsumedReport?.subCityBreakdown && data.unconsumedReport.subCityBreakdown.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 font-bold text-[10px] text-slate-500 uppercase tracking-wider">
                      <th className="p-2.5">Sub-City</th>
                      <th className="p-2.5 text-right">Allocated Quota</th>
                      <th className="p-2.5 text-right">Consumed / Dispensed</th>
                      <th className="p-2.5 text-right">Unconsumed / Forfeited</th>
                      <th className="p-2.5 text-right">Rollover to Next Month</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.unconsumedReport.subCityBreakdown.map((row: any) => (
                      <tr key={row.subCityId} className="hover:bg-slate-50/80">
                        <td className="p-2.5 font-bold text-slate-800">{row.subCityName}</td>
                        <td className="p-2.5 text-right font-mono">{row.allocatedLiters.toLocaleString()} L</td>
                        <td className="p-2.5 text-right font-mono text-emerald-700 font-bold">
                          {row.consumedLiters.toLocaleString()} L
                        </td>
                        <td className="p-2.5 text-right font-mono text-amber-800 font-bold">
                          {row.unconsumedLiters.toLocaleString()} L
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-slate-400">0 L (Expired)</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Section 2: Fuel Distribution by Station Table */}
          <div className="bg-white border border-gov-line rounded-xl overflow-hidden shadow-sm">
            <div className="p-[16px_18px] border-b border-gov-line flex justify-between items-center">
              <h3 className="text-xs font-bold text-gov-ink uppercase tracking-wider flex items-center gap-2">
                <Building2 size={16} className="text-gov-blue" />
                <span>Fuel Station Distribution Records</span>
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gov-line bg-gray-50/50">
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">Station Name</th>
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">Location</th>
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">Sub-City Links</th>
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">Dispensed Volume</th>
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">Total Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data?.stationSummary?.map((st: any) => (
                    <tr key={st.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="p-3 font-semibold text-gov-ink">
                        <div>{st.name}</div>
                        <div className="text-[10px] font-mono text-gov-muted">{st.code}</div>
                      </td>
                      <td className="p-3 text-gov-muted">{st.location}</td>
                      <td className="p-3 font-semibold text-gov-blue">{st.subCityAssignmentsCount || 0} Sub-Cities</td>
                      <td className="p-3 font-bold text-gov-ink font-mono">{st.dispensedLiters.toLocaleString()} L</td>
                      <td className="p-3 font-bold text-gov-ink font-mono">{st.totalRevenueBirr.toLocaleString()} ETB</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= REPORT TYPE: AGRICULTURE ================= */}
      {reportType === 'agriculture' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
            <div className="bg-white border rounded-xl p-4 shadow-sm">
              <div className="text-xs text-gov-muted">Eligible Farmers</div>
              <div className="text-2xl font-bold text-gov-ink mt-1">{data?.eligibilityCounts?.ELIGIBLE || 0}</div>
            </div>
            <div className="bg-white border rounded-xl p-4 shadow-sm">
              <div className="text-xs text-gov-muted">Under Review</div>
              <div className="text-2xl font-bold text-amber-600 mt-1">{data?.eligibilityCounts?.UNDER_REVIEW || 0}</div>
            </div>
            <div className="bg-white border rounded-xl p-4 shadow-sm">
              <div className="text-xs text-gov-muted">Suspended</div>
              <div className="text-2xl font-bold text-red-600 mt-1">{data?.eligibilityCounts?.SUSPENDED || 0}</div>
            </div>
            <div className="bg-white border rounded-xl p-4 shadow-sm">
              <div className="text-xs text-gov-muted">Ineligible</div>
              <div className="text-2xl font-bold text-slate-500 mt-1">{data?.eligibilityCounts?.INELIGIBLE || 0}</div>
            </div>
          </div>

          <div className="bg-white border border-gov-line rounded-xl overflow-hidden shadow-sm">
            <div className="p-4 border-b">
              <h3 className="text-xs font-bold text-gov-ink uppercase tracking-wider">Sub-City & Kebele Distribution</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b bg-gray-50">
                    <th className="p-3">Sub-City</th>
                    <th className="p-3">Code</th>
                    <th className="p-3">Registered Farmers</th>
                    <th className="p-3">Kebeles Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data?.subCityBreakdown?.map((sc: any) => (
                    <tr key={sc.id} className="hover:bg-gray-50">
                      <td className="p-3 font-semibold">{sc.name}</td>
                      <td className="p-3 font-mono">{sc.code}</td>
                      <td className="p-3 font-bold text-gov-ink">{sc.totalFarmers}</td>
                      <td className="p-3 text-gov-muted">{sc.kebeles?.length || 0} Kebeles</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= REPORT TYPE: TRADE ================= */}
      {reportType === 'trade' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="bg-white border rounded-xl p-4 shadow-sm">
              <div className="text-xs text-gov-muted">Authorized Quota Volume</div>
              <div className="text-2xl font-bold text-gov-ink mt-1">
                {Number(data?.authorizationsSummary?.totalAuthorizedLiters || 0).toLocaleString()} L
              </div>
            </div>
            <div className="bg-white border rounded-xl p-4 shadow-sm">
              <div className="text-xs text-gov-muted">Total Dispensed Fuel</div>
              <div className="text-2xl font-bold text-gov-blue mt-1">
                {Number(data?.authorizationsSummary?.totalConsumedLiters || 0).toLocaleString()} L
              </div>
            </div>
            <div className="bg-white border rounded-xl p-4 shadow-sm">
              <div className="text-xs text-gov-muted">Active Shortage Alerts</div>
              <div className="text-2xl font-bold text-amber-600 mt-1">
                {data?.activeShortages?.length || 0}
              </div>
            </div>
          </div>

          <div className="bg-white border border-gov-line rounded-xl overflow-hidden shadow-sm">
            <div className="p-4 border-b">
              <h3 className="text-xs font-bold text-gov-ink uppercase tracking-wider">Official Station Performance</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b bg-gray-50">
                    <th className="p-3">Station</th>
                    <th className="p-3">Representative</th>
                    <th className="p-3">Sub-Cities Covered</th>
                    <th className="p-3">Transactions</th>
                    <th className="p-3">Dispensed Volume</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data?.stationReports?.map((st: any) => (
                    <tr key={st.id} className="hover:bg-gray-50">
                      <td className="p-3 font-semibold">
                        <div>{st.name}</div>
                        <div className="text-[10px] font-mono text-gov-muted">{st.code}</div>
                      </td>
                      <td className="p-3">
                        {st.representative ? (
                          <span className="text-green-700 font-semibold">{st.representative.fullName}</span>
                        ) : (
                          <span className="text-amber-600 font-semibold">Unassigned</span>
                        )}
                      </td>
                      <td className="p-3 text-gov-muted">
                        {st.subCitiesCovered?.join(', ') || 'None assigned'}
                      </td>
                      <td className="p-3 font-mono font-medium">{st.transactionsCount}</td>
                      <td className="p-3 font-mono font-bold text-gov-ink">{st.dispensedLiters.toLocaleString()} L</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= REPORT TYPE: STATION ================= */}
      {reportType === 'station' && (
        <div className="space-y-6">
          <div className="bg-white border rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex justify-between items-center border-b pb-3">
              <div>
                <h2 className="text-base font-bold text-gov-ink">{data?.station?.name || 'Fuel Station'}</h2>
                <p className="text-xs text-gov-muted">{data?.station?.code} • {data?.station?.location}</p>
              </div>
              <StatusBadge status={data?.station?.isActive ? 'ACTIVE' : 'INACTIVE'} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs">
              <div>
                <span className="text-gov-muted">Total Transactions:</span>
                <div className="text-xl font-bold text-gov-ink">{data?.summary?.totalTransactions || 0}</div>
              </div>
              <div>
                <span className="text-gov-muted">Dispensed Volume:</span>
                <div className="text-xl font-bold text-gov-blue">{Number(data?.summary?.totalDispensedLiters || 0).toLocaleString()} L</div>
              </div>
              <div>
                <span className="text-gov-muted">Verified Scans Success:</span>
                <div className="text-xl font-bold text-green-700">{data?.verificationSummary?.successCount || 0} / {data?.verificationSummary?.total || 0}</div>
              </div>
            </div>
          </div>

          {/* Verification rejection breakdown */}
          {data?.verificationSummary?.rejectionBreakdown && Object.keys(data.verificationSummary.rejectionBreakdown).length > 0 && (
            <div className="bg-white border rounded-xl p-4 shadow-sm space-y-2 text-xs">
              <h3 className="font-bold text-gov-ink uppercase tracking-wider text-[11px]">Rejection Reason Breakdown</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {Object.entries(data.verificationSummary.rejectionBreakdown).map(([reason, count]) => (
                  <div key={reason} className="p-2.5 rounded-lg bg-red-50/50 border border-red-100 flex justify-between items-center">
                    <span className="font-mono text-red-900 text-[11px] truncate">{reason}</span>
                    <span className="font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded-full">{count as number}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
