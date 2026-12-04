import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AllocationSnapshot, BuilderSubCity, FuelRequest } from '../types';
import { RequirementBreakdown } from '../components/requirements/RequirementBreakdown';
import { StatusBadge } from '../components/common/StatusBadge';
import { currentEthiopian, formatEthiopianDate, formatPeriod } from '../utils/ethiopianCalendar';
import { downloadExcel } from '../utils/excel';
import {
  getBuilderHierarchy,
  getRequestHierarchy,
  getRequirementSummary,
  RequirementSubCity,
} from '../utils/monthlyRequirement';

interface BlockedFarmerNotice {
  farmerId: string;
  farmerCode: string;
  fullName: string;
  kebeleName: string;
  subCityName: string;
  reason: string;
}

interface BuilderData {
  title: string;
  periodMonth: number;
  periodYear: number;
  periodName: string;
  summary: {
    totalEligibleFarmers: number;
    totalFuelDemandLiters: number;
    totalDieselLiters: number;
    totalBenzeneLiters: number;
    blockedCount?: number;
  };
  blockedFarmers?: BlockedFarmerNotice[];
  subCities: BuilderSubCity[];
}

interface RequirementDetailResponse {
  request: FuelRequest;
  snapshot: AllocationSnapshot | null;
}

export const MonthlyRequirementDetailPage: React.FC = () => {
  const { requestId = '' } = useParams<{ requestId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAgriculture = user?.role === 'AGRICULTURE_OFFICE';
  const isTrade = user?.role === 'TRADE_OFFICE';
  const listPath = isAgriculture ? '/requests' : '/trade/requests';

  const [request, setRequest] = useState<FuelRequest | null>(null);
  const [snapshot, setSnapshot] = useState<AllocationSnapshot | null>(null);
  const [builderData, setBuilderData] = useState<BuilderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [remarks, setRemarks] = useState('');
  const [action, setAction] = useState<'APPROVED' | 'RETURNED' | 'REJECTED' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        if (requestId === 'current') {
          if (!isAgriculture) {
            navigate(listPath, { replace: true });
            return;
          }
          const ethiopian = currentEthiopian();
          const [builderResponse, requestsResponse] = await Promise.all([
            api.get('/fuel-requests/builder-data', {
              params: { month: ethiopian.month, year: ethiopian.year },
            }),
            api.get('/fuel-requests', {
              params: { month: ethiopian.month, year: ethiopian.year, limit: 25 },
            }),
          ]);
          if (!active) return;
          const periodRequests = (requestsResponse.data.data as FuelRequest[] | undefined) || [];
          const existing = periodRequests.find((item) => item.status !== 'REJECTED');
          if (existing) {
            navigate(`/monthly-requirements/${existing.id}`, { replace: true });
            return;
          }
          setBuilderData(builderResponse.data.data);
          return;
        }

        const response = await api.get(`/fuel-requests/${requestId}`);
        if (!active) return;
        const detail: RequirementDetailResponse = response.data;
        setRequest(detail.request);
        setSnapshot(detail.snapshot);

        if (
          isAgriculture &&
          detail.request.status === 'RETURNED'
        ) {
          const builderResponse = await api.get('/fuel-requests/builder-data', {
            params: {
              month: detail.request.periodMonth,
              year: detail.request.periodYear,
            },
          });
          if (active) setBuilderData(builderResponse.data.data);
        }
      } catch (loadError: any) {
        if (active) {
          setError(loadError.response?.data?.message || 'Unable to load this monthly requirement.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [isAgriculture, listPath, navigate, requestId]);

  const usingLiveBuilderForReturned = Boolean(
    isAgriculture && request?.status === 'RETURNED' && builderData,
  );

  const hierarchy = useMemo<RequirementSubCity[]>(() => {
    if (usingLiveBuilderForReturned && builderData) {
      return getBuilderHierarchy(builderData.subCities);
    }
    if (request) return getRequestHierarchy(request, snapshot);
    return builderData ? getBuilderHierarchy(builderData.subCities) : [];
  }, [builderData, request, snapshot, usingLiveBuilderForReturned]);

  const summary = useMemo(() => {
    if (usingLiveBuilderForReturned && builderData) {
      return {
        farmerCount: builderData.summary.totalEligibleFarmers,
        dieselLiters: builderData.summary.totalDieselLiters,
        benzeneLiters: builderData.summary.totalBenzeneLiters,
        totalLiters: builderData.summary.totalFuelDemandLiters,
      };
    }
    if (request) return getRequirementSummary(request, snapshot);
    return {
      farmerCount: builderData?.summary.totalEligibleFarmers || 0,
      dieselLiters: builderData?.summary.totalDieselLiters || 0,
      benzeneLiters: builderData?.summary.totalBenzeneLiters || 0,
      totalLiters: builderData?.summary.totalFuelDemandLiters || 0,
    };
  }, [builderData, request, snapshot, usingLiveBuilderForReturned]);

  const canTradeReview =
    isTrade && request && ['SUBMITTED', 'UNDER_REVIEW'].includes(request.status);
  const canAgricultureSubmit =
    isAgriculture &&
    builderData &&
    (request ? request.status === 'RETURNED' : requestId === 'current');

  const handleTradeDecision = async () => {
    if (!request || !action) return;
    if (action !== 'APPROVED' && remarks.trim().length < 5) {
      setActionError('Enter an official reason of at least 5 characters.');
      return;
    }

    setActionLoading(true);
    setActionError(null);
    try {
      const itemDecisions = (request.items || []).map((item) => ({
        itemId: item.id,
        approvedLiters: action === 'APPROVED' ? Number(item.requestedLiters) : 0,
        itemStatus: action === 'APPROVED' ? 'APPROVED' : action === 'RETURNED' ? 'PENDING' : 'REJECTED',
      }));
      await api.post(`/trade/review-request/${request.id}`, {
        status: action,
        reviewRemarks: remarks.trim(),
        itemDecisions,
      });
      navigate(listPath);
    } catch (decisionError: any) {
      setActionError(
        decisionError.response?.data?.message || 'The Trade decision could not be saved.',
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleAgricultureSubmit = async () => {
    if (!builderData) return;
    setActionLoading(true);
    setActionError(null);
    try {
      await api.post('/fuel-requests', {
        periodMonth: builderData.periodMonth,
        periodYear: builderData.periodYear,
        title: builderData.title,
      });
      navigate(listPath);
    } catch (submitError: any) {
      setActionError(
        submitError.response?.data?.message || 'The monthly requirement could not be submitted.',
      );
    } finally {
      setActionLoading(false);
      setConfirmOpen(false);
    }
  };

  const handleExport = () => {
    const rows: unknown[][] = [
      ['Month', request ? formatPeriod(request.periodMonth, request.periodYear) : builderData?.periodName],
      ['Status', request?.status || 'Draft'],
      ['Farmers', summary.farmerCount],
      ['Diesel (L)', summary.dieselLiters],
      ['Benzene (L)', summary.benzeneLiters],
      ['Total (L)', summary.totalLiters],
      [],
      ['Sub-City', 'Kebele', 'Farmer Name', 'Farmer Code', 'Fuel Type', 'Monthly Quota (L)', 'Assigned Station'],
    ];
    hierarchy.forEach((subCity) =>
      subCity.kebeles.forEach((kebele) =>
        kebele.farmers.forEach((farmer) =>
          rows.push([
            subCity.name,
            kebele.name,
            farmer.farmerName,
            farmer.farmerCode,
            farmer.fuelTypeName,
            farmer.quotaLiters,
            farmer.assignedStation,
          ]),
        ),
      ),
    );
    const period = request
      ? formatPeriod(request.periodMonth, request.periodYear)
      : builderData?.periodName || 'monthly_requirement';
    downloadExcel(`fuel_requirement_${period.replace(/\s+/g, '_')}.xlsx`, 'Requirement', rows);
  };

  if (loading) {
    return <p className="py-12 text-center text-sm text-slate-500">Loading monthly requirement…</p>;
  }

  if (error || (!request && !builderData)) {
    return (
      <div className="space-y-4">
        <Link to={listPath} className="inline-flex items-center gap-1 text-xs font-semibold text-gov-blue">
          <ArrowLeft size={14} /> Back to monthly requirements
        </Link>
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error || 'No monthly requirement data is available.'}
        </div>
      </div>
    );
  }

  const periodName = request
    ? formatPeriod(request.periodMonth, request.periodYear)
    : builderData?.periodName || '';
  const isDraft = !request;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link to={listPath} className="inline-flex items-center gap-1 text-xs font-semibold text-gov-blue hover:underline">
        <ArrowLeft size={14} /> Back to monthly requirements
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-gov-ink sm:text-2xl">
              {periodName} Fuel Requirement
            </h1>
            <StatusBadge status={request?.status || 'PENDING'} label={isDraft ? 'Preparation' : undefined} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {request
              ? `${request.requestNumber} · Requested by ${request.submittedBy?.fullName || 'Agriculture Office'}`
              : 'Prepared from the current eligible farmer and station assignment records.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download size={14} /> Export Excel
        </button>
      </header>

      {request?.status === 'RETURNED' && isAgriculture && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-bold">Returned for correction</p>
          <p className="mt-1">{request.reviewRemarks || 'Trade Office requested corrections.'}</p>
          <p className="mt-1 text-amber-800">
            Update the relevant farmer records in Farmer Registry. Resubmission uses the current authoritative farmer and station data.
          </p>
        </div>
      )}

      {isAgriculture && builderData?.blockedFarmers && builderData.blockedFarmers.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-xs text-amber-950 space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {builderData.blockedFarmers.length} eligible farmer(s) cannot be included in this month&apos;s submission yet
              </p>
              <p className="mt-0.5 text-amber-900">
                Every Sub-City must have an assigned fuel station (set by the Trade Office under{' '}
                <span className="font-semibold">Sub-City / Fuel Station Assignment</span>) and every farmer must have a positive fuel amount recorded.
              </p>
            </div>
          </div>
          <ul className="ml-6 list-disc space-y-1 text-[11px] text-amber-900">
            {builderData.blockedFarmers.slice(0, 10).map((f) => (
              <li key={f.farmerId}>
                <span className="font-semibold">{f.fullName}</span>{' '}
                <span className="font-mono text-[10px]">({f.farmerCode})</span> · {f.subCityName} / {f.kebeleName}:{' '}
                <span className="font-medium">{f.reason}</span>
              </li>
            ))}
            {builderData.blockedFarmers.length > 10 && (
              <li className="italic">…and {builderData.blockedFarmers.length - 10} more farmer(s).</li>
            )}
          </ul>
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-gov-ink">Monthly summary</h2>
          <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-500">
            {request && <span>Submitted: {formatEthiopianDate(request.submittedAt, true)}</span>}
            {request?.reviewedAt && <span>Reviewed: {formatEthiopianDate(request.reviewedAt, true)}</span>}
            {request?.submittedBy && <span>Requesting office: {request.submittedBy.fullName}</span>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 px-4 py-4 sm:grid-cols-4">
          <Summary label="Farmers" value={summary.farmerCount.toLocaleString()} />
          <Summary label="Diesel" value={`${summary.dieselLiters.toLocaleString()} L`} />
          <Summary label="Benzene" value={`${summary.benzeneLiters.toLocaleString()} L`} />
          <Summary label="Total liters" value={`${summary.totalLiters.toLocaleString()} L`} accent />
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-gov-ink">Sub-City breakdown</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Expand a Sub-City, then a Kebele, to inspect the submitted farmer rows.
          </p>
        </div>
        <div className="overflow-x-auto">
          <div className="min-w-[670px]">
            <div className="grid grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(78px,1fr))] gap-2 bg-slate-50 px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">
              <span>Sub-City / Kebele</span><span className="text-right">Farmers</span>
              <span className="text-right">Diesel</span><span className="text-right">Benzene</span><span className="text-right">Total</span>
            </div>
            <RequirementBreakdown subCities={hierarchy} />
          </div>
        </div>
      </section>

      {request?.history && request.history.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <h2 className="mb-2 text-sm font-bold text-gov-ink">Decision history</h2>
          <div className="divide-y divide-slate-100">
            {request.history.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-700">{entry.action.replace(/_/g, ' ')}</span>
                  <span className="ml-2 text-slate-500">{entry.actor?.fullName}</span>
                  {entry.feedback && <p className="mt-0.5 text-slate-600">{entry.feedback}</p>}
                </div>
                <time className="text-[10px] text-slate-500">{formatEthiopianDate(entry.createdAt, true)}</time>
              </div>
            ))}
          </div>
        </section>
      )}

      {actionError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {actionError}
        </div>
      )}

      {canTradeReview && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <label htmlFor="review-remarks" className="block text-xs font-semibold text-slate-700">
            Official remarks (required for return or rejection)
          </label>
          <textarea
            id="review-remarks"
            rows={3}
            value={remarks}
            onChange={(event) => setRemarks(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-gov-blue focus:outline-none"
            placeholder="Enter the reason or official review note"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => { setAction('REJECTED'); setActionError(null); }}
              disabled={actionLoading}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <XCircle size={14} /> Reject
            </button>
            <button
              type="button"
              onClick={() => { setAction('RETURNED'); setActionError(null); }}
              disabled={actionLoading}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <RotateCcw size={14} /> Return for correction
            </button>
            <button
              type="button"
              onClick={() => { setAction('APPROVED'); setActionError(null); }}
              disabled={actionLoading}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <CheckCircle2 size={14} /> Approve
            </button>
          </div>
          {action && (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <span className="mr-auto text-xs text-slate-600">Confirm {action.toLowerCase().replace(/_/g, ' ')}?</span>
              <button type="button" onClick={() => setAction(null)} className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTradeDecision}
                disabled={actionLoading || (action !== 'APPROVED' && remarks.trim().length < 5)}
                className="rounded-lg bg-gov-blue px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {actionLoading ? 'Saving…' : 'Confirm decision'}
              </button>
            </div>
          )}
        </section>
      )}

      {canAgricultureSubmit && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-600">
            {request
              ? 'The returned monthly request will be updated and resubmitted with one new authoritative snapshot.'
              : 'Review the current summary and farmer breakdown before sending it to Trade Office.'}
          </p>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={actionLoading || summary.farmerCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gov-blue px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Send size={14} /> {request ? 'Correct & resubmit' : 'Submit to Trade'}
          </button>
        </div>
      )}

      {!canTradeReview && !canAgricultureSubmit && request && (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-600">
          This request is read-only in its current status. Trade decisions are available only while it is awaiting review.
        </p>
      )}

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="submit-confirm-title" className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h2 id="submit-confirm-title" className="text-base font-bold text-gov-ink">
              {request ? 'Resubmit returned requirement?' : 'Submit monthly requirement?'}
            </h2>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              {request
                ? 'This reuses the same monthly request record and refreshes it from current authoritative farmer data.'
                : 'Trade Office will receive this monthly record and its submitted farmer rows for review.'}
            </p>
            {actionError && <p role="alert" className="mt-3 text-xs text-red-700">{actionError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmOpen(false)} disabled={actionLoading} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">
                Cancel
              </button>
              <button type="button" onClick={handleAgricultureSubmit} disabled={actionLoading} className="inline-flex items-center gap-1.5 rounded-lg bg-gov-blue px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                <FileText size={13} /> {actionLoading ? 'Submitting…' : 'Confirm submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Summary = ({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) => (
  <div>
    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
    <p className={`mt-1 text-lg font-bold tabular-nums ${accent ? 'text-gov-blue' : 'text-slate-800'}`}>{value}</p>
  </div>
);
