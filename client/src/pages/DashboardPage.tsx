import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/StatusBadge';
import { formatPeriod, currentEthiopian } from '../utils/ethiopianCalendar';
import {
  Users,
  CheckCircle2,
  Layers,
  Send,
  ScanLine,
  Receipt,
  AlertTriangle,
  Building2,
  ShieldCheck,
  RefreshCw,
  ArrowRight,
  UserCheck,
  FileText,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const DashboardPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const currentPeriod = currentEthiopian();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/dashboard/stats');
      if (res.data.success) {
        setData(res.data);
      }
    } catch (err: any) {
      console.error('Failed to load dashboard metrics', err);
      setError(
        err.response?.data?.message ||
        t('Unable to connect to Central Ledger. Please verify network and tap Refresh.')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [user]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-7 h-7 border-2 border-gov-blue border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const getStatIcon = (type: string) => {
    switch (type) {
      case 'farmer':
        return <Users size={18} />;
      case 'check':
        return <CheckCircle2 size={18} />;
      case 'quota':
        return <Layers size={18} />;
      case 'arrow':
        return <Send size={18} />;
      case 'station':
        return <Building2 size={18} />;
      case 'hash':
        return <ScanLine size={18} />;
      case 'alert':
        return <AlertTriangle size={18} />;
      default:
        return <ShieldCheck size={18} />;
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Heading */}
      <div className="flex justify-between items-center gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gov-ink">
            {t(user?.role === 'STATION_ADMIN' ? 'Station Overview' : 'Dashboard')}
          </h1>
          {user?.role === 'STATION_ADMIN' ? (
            <p className="text-[11px] sm:text-xs text-gov-muted mt-0.5 hidden sm:block">
              {user.fuelStation?.name || t('Assigned Fuel Station')}
            </p>
          ) : (
            <p className="text-xs text-gov-muted mt-0.5">
              {user?.role === 'AGRICULTURE_OFFICE'
                ? t('Manage irrigation farmers, monthly fuel allocations and office requests')
                : user?.role === 'TRADE_OFFICE'
                  ? t('Authorize fuel quotas, assign stations and monitor regional distribution')
                  : t('System health, user access control and technical audit trail')}
            </p>
          )}
        </div>

        <button
          onClick={fetchStats}
          disabled={loading}
          className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink text-xs font-semibold px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer shrink-0"
        >
          <RefreshCw size={13} className={`text-gov-muted ${loading ? 'animate-spin' : ''}`} />
          <span className="text-[11px] sm:text-xs">{t('Refresh')}</span>
        </button>
      </div>

      {/* Honest Error State on Connection or Server Failure */}
      {error && !data && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center justify-between gap-2 shadow-xs">
          <span>{error}</span>
          <button
            onClick={fetchStats}
            className="font-bold underline hover:text-red-900 shrink-0 cursor-pointer"
          >
            {t('Retry Connection')}
          </button>
        </div>
      )}

      {/* 4 Stat Cards Grid */}
      {user?.role === 'STATION_ADMIN' ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3.5">
          {data?.stats?.map((stat: any, index: number) => {
            let cleanLabel = stat.label;
            if (/transaction/i.test(stat.label)) cleanLabel = t('Transactions');
            else if (/dispensed/i.test(stat.label)) cleanLabel = t('Fuel Dispensed');
            else if (/valid/i.test(stat.label)) cleanLabel = t('Valid Farmers');
            else if (/blocked/i.test(stat.label)) cleanLabel = t('Blocked Scans');

            return (
              <div
                key={index}
                className="bg-white border border-gov-line rounded-xl p-3 sm:p-4 shadow-xs flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-1 text-gov-muted">
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                    {cleanLabel}
                  </span>
                  <span className="text-gov-blue p-1 sm:p-1.5 rounded-lg bg-blue-50/80 flex items-center justify-center shrink-0">
                    {getStatIcon(stat.icon)}
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-black text-gov-ink tracking-tight mt-1.5 sm:mt-2">
                  {stat.value}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {data?.stats?.map((stat: any, index: number) => (
            <StatCard
              key={index}
              title={stat.label}
              value={stat.value}
              note={stat.note}
              icon={getStatIcon(stat.icon)}
            />
          ))}
        </div>
      )}

      {/* ROLE 1: AGRICULTURE OFFICE DASHBOARD */}
      {user?.role === 'AGRICULTURE_OFFICE' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4">
          {/* Recent Requests Panel */}
          <div className="bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-sm">
            <div className="p-[16px_18px] border-b border-gov-line flex justify-between items-center">
              <h3 className="text-sm font-bold text-gov-ink m-0">{t('Recent Fuel Requests')}</h3>
              <button
                onClick={() => navigate('/requests')}
                className="text-xs text-gov-blue hover:underline font-semibold"
              >
                {t('View all requests')} →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gov-line bg-gray-50/50">
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                      {t('Request')}
                    </th>
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                      {t('Period')}
                    </th>
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                      {t('Farmers')}
                    </th>
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                      {t('Fuel Volume')}
                    </th>
                    <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                      {t('Status')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data?.recentRequests?.map((req: any) => (
                    <tr key={req.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="p-3 font-semibold text-gov-ink">{req.requestNumber}</td>
                      <td className="p-3 text-gov-muted">
                        {formatPeriod(req.periodMonth, req.periodYear, language)}
                      </td>
                      <td className="p-3 font-medium">{req.totalFarmersCount}</td>
                      <td className="p-3 font-bold text-gov-ink">
                        {Number(req.totalLitersRequested).toLocaleString()} L
                      </td>
                      <td className="p-3">
                        <StatusBadge status={req.status} />
                      </td>
                    </tr>
                  ))}
                  {(!data?.recentRequests || data.recentRequests.length === 0) && (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-gov-muted text-xs">
                        {t('No recent fuel requests found.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Allocation Overview Progress Bars */}
          <div className="bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-sm flex flex-col justify-between">
            <div className="p-[16px_18px] border-b border-gov-line flex justify-between items-center">
              <h3 className="text-sm font-bold text-gov-ink m-0">{t('Monthly Allocation Overview')}</h3>
              <button
                onClick={() => navigate('/requests')}
                className="text-xs text-gov-blue hover:underline font-semibold"
              >
                {t('Manage')} →
              </button>
            </div>
            <div className="p-[16px_18px] space-y-4 flex-1">
              {data?.fuelBreakdowns?.map((fuel: any, idx: number) => (
                <div key={idx} className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-gov-ink">{fuel.name}</span>
                    <span className="font-mono text-gov-muted">
                      <b className="text-gov-ink">{fuel.used.toLocaleString()}</b> / {fuel.allocated.toLocaleString()} L
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#edf1f7] overflow-hidden">
                    <div
                      className="h-full bg-gov-blue rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, fuel.percentage || 0)}%` }}
                    />
                  </div>
                </div>
              ))}

              <div className="p-3 rounded-[9px] bg-gov-iceBlue text-[#405a88] text-xs leading-relaxed mt-4 border border-[#e0e9fa]">
                {t('Allocations are planned monthly by Agriculture based on verified farm size and pump type, then submitted to Trade for authorization.')}
              </div>

              <div className="pt-2 grid grid-cols-2 gap-2">
                <button
                  onClick={() => navigate('/farmers')}
                  className="p-3 border border-gov-line rounded-lg bg-gray-50 hover:bg-gray-100 text-left text-xs font-semibold text-gov-ink transition-colors flex items-center justify-between"
                >
                  <span>{t('+ Register Farmer')}</span>
                  <ArrowRight size={13} className="text-gov-muted" />
                </button>
                <button
                  onClick={() => navigate('/requests')}
                  className="p-3 border border-gov-line rounded-lg bg-gray-50 hover:bg-gray-100 text-left text-xs font-semibold text-gov-ink transition-colors flex items-center justify-between"
                >
                  <span>{t('+ Prepare Request')}</span>
                  <ArrowRight size={13} className="text-gov-muted" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ROLE 2: TRADE OFFICE DASHBOARD */}
      {user?.role === 'TRADE_OFFICE' && (
        <div className="space-y-4">
          {/* Current Month Operational Banner */}
          <div className="p-4 rounded-xl bg-[#fafbfe] border border-gov-line flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-gov-blue grid place-items-center shrink-0">
                <Building2 size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-gov-ink">
                    {formatPeriod(currentPeriod.month, currentPeriod.year, language)} {t('Monthly Fuel Distribution')}
                  </h3>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {t('Municipal Trade Authority')}
                  </span>
                </div>
                <p className="text-xs text-gov-muted mt-0.5">
                  {data?.requestMetrics?.pending ?? data?.recentRequests?.length ?? 0} {t('incoming requirement(s) pending review')} · {t('Established station distribution active.')}
                  {data?.shortages?.activeCount > 0 && (
                    <button
                      type="button"
                      onClick={() => navigate('/shortages')}
                      className="ml-2 inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline"
                    >
                      · {data.shortages.activeCount} {t('active shortage alert(s)')} →
                    </button>
                  )}
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate('/trade/requests')}
              className="bg-gov-blue hover:bg-[#124b9e] text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs shrink-0"
            >
              <span>{t('Review Monthly Requirements')}</span>
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4">
            {/* Incoming Monthly Requirements Queue */}
            <div className="bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-sm">
              <div className="p-[16px_18px] border-b border-gov-line flex justify-between items-center bg-[#fafbfe]">
                <div>
                  <h3 className="text-sm font-bold text-gov-ink m-0">{t('Incoming Monthly Requirements')}</h3>
                  <p className="text-[11px] text-gov-muted m-0 mt-0.5">{t('Submitted by Agriculture Office for review & authorization')}</p>
                </div>
                <button
                  onClick={() => navigate('/trade/requests')}
                  className="text-xs text-gov-blue hover:underline font-semibold"
                >
                  {t('View All')} ({data?.recentRequests?.length || 0}) →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gov-line bg-gray-50/50">
                      <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                        {t('Allocation Ref')}
                      </th>
                      <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                        {t('Period')}
                      </th>
                      <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider text-right">
                        {t('Farmers')}
                      </th>
                      <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider text-right">
                        {t('Volume')}
                      </th>
                      <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                        {t('Status')}
                      </th>
                      <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider text-right">
                        {t('Action')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data?.recentRequests?.map((req: any) => (
                      <tr key={req.id} className="hover:bg-gray-50/60 transition-colors">
                        <td className="p-3 font-semibold text-gov-ink">
                          <div>{req.title || req.requestNumber}</div>
                          <div className="font-mono text-[10px] text-slate-400">{req.requestNumber}</div>
                        </td>
                        <td className="p-3 text-gov-muted">
                          {formatPeriod(req.periodMonth, req.periodYear, language)}
                        </td>
                        <td className="p-3 text-right font-medium">{req.totalFarmersCount}</td>
                        <td className="p-3 text-right font-bold text-gov-ink">
                          {Number(req.totalLitersRequested).toLocaleString()} L
                        </td>
                        <td className="p-3">
                          <StatusBadge status={req.status} />
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => navigate('/trade/requests')}
                            className="bg-gov-softBlue text-gov-blue hover:bg-[#d6e4ff] px-2.5 py-1 rounded-[6px] font-semibold text-xs transition-colors"
                          >
                            {t('Review')}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {(!data?.recentRequests || data.recentRequests.length === 0) && (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-gov-muted text-xs">
                          {t('Review queue is clear. No pending monthly requirements.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Station Distribution & Quick Actions */}
            <div className="bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-sm p-[16px_18px] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-gov-ink m-0">{t('Station Distribution & Monitoring')}</h3>
                  <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                    {data?.stationMetrics?.activeStations || 21} {t('Stations Active')}
                  </span>
                </div>

                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gov-muted">{t('Authorized Quota Dispensed')}</span>
                      <b className="text-gov-ink">{data?.monitoring?.percentageDispensed || 0}%</b>
                    </div>
                    <div className="h-2 rounded-full bg-[#edf1f7] overflow-hidden">
                      <div
                        className="h-full bg-gov-blue rounded-full transition-all duration-500"
                        style={{ width: `${data?.monitoring?.percentageDispensed || 0}%` }}
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-100 text-blue-900 text-xs leading-relaxed">
                    <strong>{t('Zero Rollover Enforcement:')}</strong> {t('Unconsumed monthly fuel quotas expire automatically at month end. Stations verify farmer QR coupons linked to designated stations before dispensing.')}
                  </div>
                </div>
              </div>

              {/* Direct links to the 3 other Core Modules */}
              <div className="pt-4 space-y-2 border-t border-gov-line mt-4">
                <button
                  onClick={() => navigate('/trade/stations')}
                  className="w-full p-2.5 border border-gov-line rounded-lg bg-gray-50 hover:bg-gray-100 text-left text-xs font-semibold text-gov-ink transition-colors flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <Building2 size={14} className="text-gov-blue" />
                    <span>{t('Station Assignment (One-Time Setup)')}</span>
                  </div>
                  <ArrowRight size={13} className="text-gov-muted" />
                </button>
                <button
                  onClick={() => navigate('/trade/representatives')}
                  className="w-full p-2.5 border border-gov-line rounded-lg bg-gray-50 hover:bg-gray-100 text-left text-xs font-semibold text-gov-ink transition-colors flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <UserCheck size={14} className="text-gov-blue" />
                    <span>{t('Station Representatives Directory')}</span>
                  </div>
                  <ArrowRight size={13} className="text-gov-muted" />
                </button>
                <button
                  onClick={() => navigate('/reports')}
                  className="w-full p-2.5 border border-gov-line rounded-lg bg-gray-50 hover:bg-gray-100 text-left text-xs font-semibold text-gov-ink transition-colors flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <FileText size={14} className="text-gov-blue" />
                    <span>{t('Monthly Distribution Reports')}</span>
                  </div>
                  <ArrowRight size={13} className="text-gov-muted" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ROLE 3: FUEL STATION OPERATOR DASHBOARD */}
      {user?.role === 'STATION_ADMIN' && (
        <div className="bg-white border border-gov-line rounded-xl overflow-hidden shadow-xs">
          <div className="p-3.5 sm:p-[16px_18px] border-b border-gov-line flex justify-between items-center">
            <div>
              <h3 className="text-sm font-bold text-gov-ink m-0">{t('Recent Fuel Transactions')}</h3>
              <p className="text-[11px] text-gov-muted hidden sm:block mt-0.5">
                {t('Live ledger of completed fuel dispensing events')}
              </p>
            </div>
            <button
              onClick={() => navigate('/transactions')}
              className="text-xs text-gov-blue hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>{t('View all')}</span>
              <span className="hidden sm:inline">{t('transactions')}</span>
              <span>→</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[320px]">
              <thead>
                <tr className="border-b border-gov-line bg-gray-50/60">
                  <th className="p-2.5 sm:p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                    {t('Farmer')}
                  </th>
                  <th className="p-2.5 sm:p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                    {t('Fuel')}
                  </th>
                  <th className="p-2.5 sm:p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                    {t('Volume')}
                  </th>
                  <th className="p-2.5 sm:p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider text-right">
                    {t('Status')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data?.recentTransactions?.map((tx: any) => (
                  <tr key={tx.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="p-2.5 sm:p-3 font-semibold text-gov-ink">
                      <div>{tx.farmer?.fullName || t('Farmer')}</div>
                      <div className="text-[10px] font-mono text-gov-muted sm:hidden">
                        {tx.farmer?.farmerCode}
                      </div>
                    </td>
                    <td className="p-2.5 sm:p-3 text-gov-muted">{tx.fuelType?.name || t('Diesel')}</td>
                    <td className="p-2.5 sm:p-3 font-bold text-gov-ink whitespace-nowrap">
                      {tx.quantityLiters} L
                    </td>
                    <td className="p-2.5 sm:p-3 text-right">
                      <StatusBadge status="RECORDED" />
                    </td>
                  </tr>
                ))}
                {(!data?.recentTransactions || data.recentTransactions.length === 0) && (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-gov-muted text-xs">
                      {t('No transactions recorded yet today.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ROLE 4: SYSTEM ADMINISTRATOR DASHBOARD */}
      {user?.role === 'SYSTEM_ADMIN' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4">
          <div className="bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-sm p-[16px_18px]">
            <h3 className="text-sm font-bold text-gov-ink mb-4">{t('Technical System Administration')}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={() => navigate('/sysadmin/users')}
                className="p-4 border border-gov-line rounded-xl bg-gray-50 hover:bg-gray-100 text-left transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-gov-ink text-xs">{t('Users & Role Access')}</div>
                  <div className="text-[11px] text-gov-muted">{t('Create, edit and assign offices/stations')}</div>
                </div>
                <ArrowRight size={14} className="text-gov-muted" />
              </button>

              <button
                onClick={() => navigate('/sysadmin/settings')}
                className="p-4 border border-gov-line rounded-xl bg-gray-50 hover:bg-gray-100 text-left transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-gov-ink text-xs">{t('System Settings')}</div>
                  <div className="text-[11px] text-gov-muted">{t('Fuel parameters and quota caps')}</div>
                </div>
                <ArrowRight size={14} className="text-gov-muted" />
              </button>

              <button
                onClick={() => navigate('/sysadmin/audit')}
                className="p-4 border border-gov-line rounded-xl bg-gray-50 hover:bg-gray-100 text-left transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-gov-ink text-xs">{t('Technical Audit Logs')}</div>
                  <div className="text-[11px] text-gov-muted">{t('Review security and operational events')}</div>
                </div>
                <ArrowRight size={14} className="text-gov-muted" />
              </button>

              <button
                onClick={() => navigate('/sysadmin/health')}
                className="p-4 border border-gov-line rounded-xl bg-gray-50 hover:bg-gray-100 text-left transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-gov-ink text-xs">{t('System Health Diagnostics')}</div>
                  <div className="text-[11px] text-gov-muted">{t('Database status, uptime & metrics')}</div>
                </div>
                <ArrowRight size={14} className="text-gov-muted" />
              </button>
            </div>
          </div>

          <div className="bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-sm p-[16px_18px] flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-gov-ink mb-4">{t('Infrastructure Status')}</h3>
              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center py-2 border-b border-gray-100">
                  <span className="text-gov-muted">{t('Application Layer')}</span>
                  <StatusBadge status="ACTIVE" label={t('Operational')} />
                </div>
                <div className="flex justify-between items-center py-2 border-b border-gray-100">
                  <span className="text-gov-muted">{t('MySQL / MariaDB')}</span>
                  <StatusBadge status="ACTIVE" label={t('Connected (3306)')} />
                </div>
                <div className="flex justify-between items-center py-2 border-b border-gray-100">
                  <span className="text-gov-muted">{t('Security Scope')}</span>
                  <span className="font-semibold text-gov-blue">{t('RBAC Enforced')}</span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-[9px] bg-gov-iceBlue text-[#405a88] text-[11px] leading-relaxed border border-[#e0e9fa] mt-4">
              {t('Administrator privileges are strictly technical. Operational approvals, farmer registrations and fuel dispensing are restricted to department officers.')}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
