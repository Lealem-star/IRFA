import React, { useCallback, useEffect, useState } from 'react';
import { Eye, FileWarning, RefreshCw, Search, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { StatusBadge } from '../components/common/StatusBadge';
import { formatEthiopianDate } from '../utils/ethiopianCalendar';

type DiscrepancyStatus =
  | 'REPORTED'
  | 'UNDER_INVESTIGATION'
  | 'VERIFIED_PHYSICAL_DISPENSE'
  | 'DISMISSED_NO_DISPENSE'
  | 'RESOLVED';

const NEXT_TRANSITIONS: Record<DiscrepancyStatus, DiscrepancyStatus[]> = {
  REPORTED: ['UNDER_INVESTIGATION', 'DISMISSED_NO_DISPENSE'],
  UNDER_INVESTIGATION: ['VERIFIED_PHYSICAL_DISPENSE', 'DISMISSED_NO_DISPENSE'],
  VERIFIED_PHYSICAL_DISPENSE: ['RESOLVED'],
  DISMISSED_NO_DISPENSE: ['RESOLVED'],
  RESOLVED: [],
};

export const ReconciliationPage: React.FC = () => {
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [agNotes, setAgNotes] = useState('');
  const [tradeStatus, setTradeStatus] = useState<DiscrepancyStatus | ''>('');
  const [tradeNotes, setTradeNotes] = useState('');
  const [evidenceRef, setEvidenceRef] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/reconciliation/discrepancies', {
        params: {
          search: search || undefined,
          status: statusFilter || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        },
      });
      if (res.data?.success) {
        setItems(res.data.data || []);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || t('Failed to load offline discrepancies.'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, fromDate, toDate, t]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const openDetail = async (id: string) => {
    setSelectedId(id);
    setDetailLoading(true);
    setActionError(null);
    setAgNotes('');
    setTradeNotes('');
    setEvidenceRef('');
    try {
      const res = await api.get(`/reconciliation/discrepancies/${id}`);
      if (res.data?.success) {
        setDetail(res.data);
        const curStatus = res.data.discrepancy.status as DiscrepancyStatus;
        setTradeStatus(NEXT_TRANSITIONS[curStatus]?.[0] || '');
      }
    } catch (err: any) {
      setActionError(err.response?.data?.message || t('Failed to load discrepancy details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAgricultureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await api.patch(`/reconciliation/discrepancies/${selectedId}/agriculture-findings`, {
        agricultureNotes: agNotes,
        evidenceRef: evidenceRef || undefined,
      });
      await openDetail(selectedId);
      await fetchList();
    } catch (err: any) {
      setActionError(err.response?.data?.message || t('Failed to save Agriculture findings.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleTradeReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !tradeStatus || actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await api.patch(`/reconciliation/discrepancies/${selectedId}/review`, {
        status: tradeStatus,
        reviewNotes: tradeNotes,
        evidenceRef: evidenceRef || undefined,
      });
      await openDetail(selectedId);
      await fetchList();
    } catch (err: any) {
      setActionError(err.response?.data?.message || t('Failed to update discrepancy status.'));
    } finally {
      setActionBusy(false);
    }
  };

  const d = detail?.discrepancy;
  const availableTransitions = d ? NEXT_TRANSITIONS[d.status as DiscrepancyStatus] || [] : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gov-ink flex items-center gap-2">
            <FileWarning size={22} className="text-amber-600" />
            {t('Offline Discrepancy Reconciliation')}
          </h1>
          <p className="text-xs text-gov-muted mt-0.5">
            {t('Audit-only investigation of historical offline records. Does not create transactions or modify fuel quotas.')}
          </p>
        </div>
        <button
          type="button"
          onClick={fetchList}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-gov-line rounded-lg text-gov-ink hover:bg-slate-50"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          {t('Refresh')}
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gov-line rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
        <div className="relative sm:col-span-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search clientTxId, Farmer ID, or name...')}
            className="w-full pl-9 pr-3 py-2 border border-gov-line rounded-lg text-xs"
          />
          <Search size={14} className="absolute left-3 top-2.5 text-gov-muted" />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-gov-line rounded-lg px-3 py-2 text-xs bg-white"
        >
          <option value="">{t('All Statuses')}</option>
          <option value="REPORTED">{t('Reported')}</option>
          <option value="UNDER_INVESTIGATION">{t('Under Investigation')}</option>
          <option value="VERIFIED_PHYSICAL_DISPENSE">{t('Verified Physical Dispense')}</option>
          <option value="DISMISSED_NO_DISPENSE">{t('Dismissed (No Dispense)')}</option>
          <option value="RESOLVED">{t('Resolved')}</option>
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            aria-label={t('From Date')}
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-1/2 border border-gov-line rounded-lg px-2 py-2 text-xs"
          />
          <input
            type="date"
            aria-label={t('To Date')}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-1/2 border border-gov-line rounded-lg px-2 py-2 text-xs"
          />
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* List */}
      <div className="bg-white border border-gov-line rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gov-line bg-slate-50 text-gov-muted">
                <th className="p-3">{t('Client Tx ID')}</th>
                <th className="p-3">{t('Station')}</th>
                <th className="p-3">{t('Farmer')}</th>
                <th className="p-3">{t('Fuel & Litres')}</th>
                <th className="p-3">{t('Reported')}</th>
                <th className="p-3">{t('Status')}</th>
                <th className="p-3 text-right">{t('Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="p-3 font-mono text-[11px]">{row.clientTxId}</td>
                  <td className="p-3 font-medium">{row.fuelStation?.name || '—'}</td>
                  <td className="p-3">
                    <div className="font-semibold text-gov-ink">{row.farmerNameSnapshot}</div>
                    <div className="text-[10px] font-mono text-gov-blue">{row.farmerCodeSnapshot}</div>
                  </td>
                  <td className="p-3 font-semibold">
                    {row.fuelTypeNameSnapshot} · {Number(row.quantityLiters)} L
                  </td>
                  <td className="p-3 text-gov-muted">{formatEthiopianDate(row.reportedAt, true, language)}</td>
                  <td className="p-3">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => openDetail(row.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-gov-line hover:bg-slate-100 text-xs font-semibold"
                    >
                      <Eye size={12} /> {t('Inspect')}
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gov-muted">
                    {t('No offline discrepancy records found.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail & Review Modal */}
      {selectedId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-2xl rounded-xl bg-white shadow-xl border border-gov-line overflow-hidden flex flex-col max-h-[88vh]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gov-line bg-slate-50">
              <h2 className="text-sm font-bold text-gov-ink">{t('Discrepancy Investigation Details')}</h2>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {detailLoading || !d ? (
                <div className="py-10 text-center text-gov-muted">{t('Loading...')}</div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div>
                      <span className="text-gov-muted">{t('Status')}:</span>{' '}
                      <StatusBadge status={d.status} />
                    </div>
                    <div>
                      <span className="text-gov-muted">{t('Station')}:</span>{' '}
                      <span className="font-semibold">{d.fuelStation?.name}</span>
                    </div>
                    <div>
                      <span className="text-gov-muted">{t('Farmer')}:</span>{' '}
                      <span className="font-semibold">{d.farmerNameSnapshot} ({d.farmerCodeSnapshot})</span>
                    </div>
                    <div>
                      <span className="text-gov-muted">{t('Fuel & Litres')}:</span>{' '}
                      <span className="font-semibold">{d.fuelTypeNameSnapshot} · {Number(d.quantityLiters)} L</span>
                    </div>
                    <div>
                      <span className="text-gov-muted">{t('Submitted By (Representative)')}:</span>{' '}
                      <span>{d.reportedBy?.fullName || '—'}</span>
                    </div>
                    <div>
                      <span className="text-gov-muted">{t('Server Reported At')}:</span>{' '}
                      <span>{formatEthiopianDate(d.reportedAt, true, language)}</span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-gov-muted">{t('Device-recorded local time (untrusted)')}:</span>{' '}
                      <span>
                        {d.localCreatedAt
                          ? formatEthiopianDate(d.localCreatedAt, true, language)
                          : t('Not available / invalid')}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-gov-muted">{t('Report-time Sub-City & Assignment Snapshot (captured at report time)')}:</span>{' '}
                      <span>
                        {d.subCityNameSnapshot || '—'} · {d.stationAssignmentStatusSnapshot || 'NONE'}
                      </span>
                    </div>
                  </div>

                  {d.agricultureNotes && (
                    <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
                      <div className="font-semibold text-blue-900">{t('Agriculture Office Findings')}</div>
                      <p className="mt-1 text-blue-800">{d.agricultureNotes}</p>
                    </div>
                  )}

                  {/* History */}
                  <div>
                    <h3 className="font-bold text-gov-ink mb-2">{t('Investigation History')}</h3>
                    <div className="space-y-2">
                      {(d.history || []).map((h: any) => (
                        <div key={h.id} className="p-2.5 rounded border border-slate-200 bg-slate-50">
                          <div className="flex justify-between">
                            <span className="font-semibold">{h.action} → {h.toStatus}</span>
                            <span className="text-gov-muted">{formatEthiopianDate(h.createdAt, true, language)}</span>
                          </div>
                          <div className="text-[11px] text-gov-muted mt-0.5">
                            {h.actor?.fullName} ({h.actor?.role}){h.notes ? ` — ${h.notes}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {actionError && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
                      {actionError}
                    </div>
                  )}

                  {/* Agriculture Findings Form */}
                  {user?.role === 'AGRICULTURE_OFFICE' && d.status !== 'RESOLVED' && (
                    <form onSubmit={handleAgricultureSubmit} className="space-y-2.5 pt-3 border-t border-gov-line">
                      <h3 className="font-bold text-gov-ink">{t('Record Farmer Eligibility & Allocation Findings')}</h3>
                      <textarea
                        rows={2}
                        required
                        minLength={5}
                        value={agNotes}
                        onChange={(e) => setAgNotes(e.target.value)}
                        placeholder={t('Enter farmer eligibility and monthly allocation findings (min 5 chars)...')}
                        className="w-full border border-gov-line rounded-lg p-2.5 text-xs"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={actionBusy}
                          className="px-3.5 py-2 rounded-lg bg-gov-blue text-white font-semibold text-xs disabled:opacity-50"
                        >
                          {actionBusy ? t('Saving...') : t('Save Findings')}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Trade Review Form */}
                  {user?.role === 'TRADE_OFFICE' && availableTransitions.length > 0 && (
                    <form onSubmit={handleTradeReview} className="space-y-2.5 pt-3 border-t border-gov-line">
                      <h3 className="font-bold text-gov-ink">{t('Trade Office Reconciliation Decision')}</h3>
                      <select
                        value={tradeStatus}
                        onChange={(e) => setTradeStatus(e.target.value as DiscrepancyStatus)}
                        className="w-full border border-gov-line rounded-lg px-3 py-2 text-xs bg-white"
                      >
                        {availableTransitions.map((st) => (
                          <option key={st} value={st}>
                            {st.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                      <textarea
                        rows={2}
                        required
                        minLength={5}
                        value={tradeNotes}
                        onChange={(e) => setTradeNotes(e.target.value)}
                        placeholder={t('Enter official review notes (min 5 chars)...')}
                        className="w-full border border-gov-line rounded-lg p-2.5 text-xs"
                      />
                      <input
                        type="text"
                        value={evidenceRef}
                        onChange={(e) => setEvidenceRef(e.target.value)}
                        placeholder={t('Optional evidence reference (e.g., logbook ref)')}
                        className="w-full border border-gov-line rounded-lg px-3 py-2 text-xs"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={actionBusy}
                          className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white font-semibold text-xs disabled:opacity-50"
                        >
                          {actionBusy ? t('Updating...') : t('Record Decision')}
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
