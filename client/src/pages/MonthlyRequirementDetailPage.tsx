import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AllocationSnapshot, BuilderSubCity, FuelRequest } from '../types';
import { RequirementBreakdown } from '../components/requirements/RequirementBreakdown';
import { EditFarmerModal } from '../components/farmers/EditFarmerModal';
import { translateBuilderBlockReasonAm } from '../utils/blockGuidance';
import { StatusBadge } from '../components/common/StatusBadge';
import { currentEthiopian, formatEthiopianDate, formatPeriod } from '../utils/ethiopianCalendar';
import { downloadExcel } from '../utils/excel';
import {
  getBuilderHierarchy,
  getRequestHierarchy,
  getRequirementSummary,
  RequirementSubCity,
  summarizeSelectedFarmers,
} from '../utils/monthlyRequirement';
import { useLanguage } from '../context/LanguageContext';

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
  const { t, language } = useLanguage();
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
  const [tradeModalStep, setTradeModalStep] = useState<1 | 2>(1);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [excludedFarmerIds, setExcludedFarmerIds] = useState<Set<string>>(() => new Set());
  const [editingFarmerId, setEditingFarmerId] = useState<string | null>(null);

  const refreshBuilderData = async () => {
    if (!builderData) return;
    try {
      const builderResponse = await api.get('/fuel-requests/builder-data', {
        params: {
          month: builderData.periodMonth,
          year: builderData.periodYear,
        },
      });
      setBuilderData(builderResponse.data.data);
    } catch {
      // ignore silent refresh failure
    }
  };

  useEffect(() => {
    setExcludedFarmerIds(new Set());
  }, [requestId]);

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
          setError(loadError.response?.data?.message || t('Unable to load this monthly requirement.'));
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

  const canTradeReview =
    isTrade && request && ['SUBMITTED', 'UNDER_REVIEW'].includes(request.status);
  const canAgricultureSubmit =
    isAgriculture &&
    builderData &&
    (request ? request.status === 'RETURNED' : requestId === 'current');

  const summary = useMemo(() => {
    if (canAgricultureSubmit) {
      return summarizeSelectedFarmers(hierarchy, excludedFarmerIds);
    }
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
  }, [builderData, canAgricultureSubmit, excludedFarmerIds, hierarchy, request, snapshot, usingLiveBuilderForReturned]);

  const handleToggleFarmer = (farmerId: string) => {
    setExcludedFarmerIds((prev) => {
      const next = new Set(prev);
      if (next.has(farmerId)) {
        next.delete(farmerId);
      } else {
        next.add(farmerId);
      }
      return next;
    });
  };

  const handleToggleAllFiltered = (farmerIds: string[], shouldInclude: boolean) => {
    setExcludedFarmerIds((prev) => {
      const next = new Set(prev);
      for (const id of farmerIds) {
        if (shouldInclude) {
          next.delete(id);
        } else {
          next.add(id);
        }
      }
      return next;
    });
  };

  const handleTradeDecision = async () => {
    if (!request || !action) return;
    if (action !== 'APPROVED' && remarks.trim().length < 5) {
      setActionError(t('Enter an official reason of at least 5 characters.'));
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
        decisionError.response?.data?.message || t('The Trade decision could not be saved.'),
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
      const selectedFarmerIds = Array.from(
        new Set(
          hierarchy.flatMap((subCity) =>
            subCity.kebeles.flatMap((kebele) =>
              kebele.farmers
                .filter((farmer) => !excludedFarmerIds.has(farmer.farmerId))
                .map((farmer) => farmer.farmerId),
            ),
          ),
        ),
      );
      await api.post('/fuel-requests', {
        periodMonth: builderData.periodMonth,
        periodYear: builderData.periodYear,
        title: builderData.title,
        ...(excludedFarmerIds.size > 0
          ? { items: selectedFarmerIds.map((farmerId) => ({ farmerId })) }
          : {}),
      });
      navigate(listPath);
    } catch (submitError: any) {
      setActionError(
        submitError.response?.data?.message || t('The monthly requirement could not be submitted.'),
      );
    } finally {
      setActionLoading(false);
      setConfirmOpen(false);
    }
  };

  const handleExport = () => {
    const rows: unknown[][] = [
      ['Month', request ? formatPeriod(request.periodMonth, request.periodYear, language) : builderData?.periodName],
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
        kebele.farmers.forEach((farmer) => {
          if (canAgricultureSubmit && excludedFarmerIds.has(farmer.farmerId)) return;
          rows.push([
            subCity.name,
            kebele.name,
            farmer.farmerName,
            farmer.farmerCode,
            farmer.fuelTypeName,
            farmer.quotaLiters,
            farmer.assignedStation,
          ]);
        }),
      ),
    );
    const period = request
      ? formatPeriod(request.periodMonth, request.periodYear, language)
      : builderData?.periodName || 'monthly_requirement';
    downloadExcel(`fuel_requirement_${period.replace(/\s+/g, '_')}.xlsx`, 'Requirement', rows);
  };

  if (loading) {
    return <p className="py-12 text-center text-sm text-slate-500">{t('Loading monthly requirement…')}</p>;
  }

  if (error || (!request && !builderData)) {
    return (
      <div className="space-y-4">
        <Link to={listPath} className="inline-flex items-center gap-1 text-xs font-semibold text-gov-blue">
          <ArrowLeft size={14} /> {t('Back to monthly requirements')}
        </Link>
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error || t('No monthly requirement data is available.')}
        </div>
      </div>
    );
  }

  const periodName = request
    ? formatPeriod(request.periodMonth, request.periodYear, language)
    : builderData?.periodName || '';
  const isDraft = !request;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link to={listPath} className="inline-flex items-center gap-1 text-xs font-semibold text-gov-blue hover:underline">
        <ArrowLeft size={14} /> {t('Back to monthly requirements')}
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-gov-ink sm:text-2xl">
              {periodName} {t('Fuel Requirement')}
            </h1>
            <StatusBadge status={request?.status || 'PENDING'} label={isDraft ? t('Preparation') : undefined} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {request
              ? `${request.requestNumber} · ${t('Requested by')} ${request.submittedBy?.fullName || t('Agriculture Office')}`
              : t('Prepared from the current eligible farmer and station assignment records.')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download size={14} /> {t('Export Excel')}
        </button>
      </header>

      {request?.status === 'RETURNED' && isAgriculture && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-bold">{t('Returned for correction')}</p>
          <p className="mt-1">{request.reviewRemarks || t('Trade Office requested corrections.')}</p>
          <p className="mt-1 text-amber-800">
            {t('Update the relevant farmer records in Farmer Registry. Resubmission uses the current authoritative farmer and station data.')}
          </p>
        </div>
      )}

      {isAgriculture && builderData?.blockedFarmers && builderData.blockedFarmers.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-xs text-amber-950 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-amber-950">
                {builderData.blockedFarmers.length} ብቁ አርሶ አደር(ዎች) በዚህ ወር ጥያቄ ውስጥ መካተት አልቻሉም ({builderData.blockedFarmers.length} farmer(s) excluded)
              </p>
              <p className="text-amber-900">
                <span className="font-semibold">ሚመለከተው አካል:</span> የግብርና መምሪያ ({t('Agriculture Office')}) — ከታች ባሉት አርሶ አደሮች ላይ &quot;{t('Edit')}&quot; በመጫን የነዳጅ አይነትና ወርሃዊ የሊትር መጠን ያስተካክሉ።
              </p>
            </div>
          </div>
          <ul className="ml-6 space-y-1.5 text-[11px] text-amber-900">
            {builderData.blockedFarmers.slice(0, 10).map((f) => (
              <li key={f.farmerId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white/70 px-3 py-1.5">
                <div>
                  <span className="font-semibold text-slate-900">{f.fullName}</span>{' '}
                  <span className="font-mono text-[10px] text-slate-600">({f.farmerCode})</span> · {f.subCityName} / {f.kebeleName}
                  <p className="mt-0.5 font-medium text-amber-900">{translateBuilderBlockReasonAm(f.reason, language)}</p>
                  <p className="text-[10px] text-slate-500">{f.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingFarmerId(f.farmerId)}
                  className="inline-flex items-center gap-1 rounded-md border border-gov-blue/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-gov-blue hover:bg-blue-50"
                >
                  <Edit3 size={11} /> {t('Edit')}
                </button>
              </li>
            ))}
            {builderData.blockedFarmers.length > 10 && (
              <li className="italic">…እና {builderData.blockedFarmers.length - 10} ተጨማሪ አርሶ አደሮች ({t('and')} {builderData.blockedFarmers.length - 10} {t('more')}).</li>
            )}
          </ul>
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-gov-ink">{t('Monthly summary')}</h2>
          <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-500">
            {request && <span>{t('Submitted')}: {formatEthiopianDate(request.submittedAt, true, language)}</span>}
            {request?.reviewedAt && <span>{t('Reviewed')}: {formatEthiopianDate(request.reviewedAt, true, language)}</span>}
            {request?.submittedBy && <span>{t('Requesting office')}: {request.submittedBy.fullName}</span>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 px-4 py-4 sm:grid-cols-4">
          <Summary label={t('Farmers')} value={summary.farmerCount.toLocaleString()} />
          <Summary label={t('Diesel')} value={`${summary.dieselLiters.toLocaleString()} L`} />
          <Summary label={t('Benzene')} value={`${summary.benzeneLiters.toLocaleString()} L`} />
          <Summary label={t('Total liters')} value={`${summary.totalLiters.toLocaleString()} L`} accent />
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <div>
            <h2 className="text-sm font-bold text-gov-ink">{t('Farmer List by Sub-City &amp; Kebele')}</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {canAgricultureSubmit
                ? t('Filter by Sub-City and Kebele. All eligible farmers are selected by default; uncheck any farmer to exclude them from this request.')
                : t('Filter by Sub-City and Kebele to inspect the submitted farmer rows.')}
            </p>
          </div>
          {canAgricultureSubmit && excludedFarmerIds.size > 0 && (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
              {excludedFarmerIds.size} {excludedFarmerIds.size === 1 ? t('farmer') : t('farmers')} {t('excluded')}
            </span>
          )}
        </div>
        <RequirementBreakdown
          subCities={hierarchy}
          selectable={Boolean(canAgricultureSubmit)}
          excludedFarmerIds={excludedFarmerIds}
          onToggleFarmer={handleToggleFarmer}
          onToggleAllFiltered={handleToggleAllFiltered}
          onEditFarmer={canAgricultureSubmit ? setEditingFarmerId : undefined}
        />
      </section>

      {request?.history && request.history.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <h2 className="mb-2 text-sm font-bold text-gov-ink">{t('Decision history')}</h2>
          <div className="divide-y divide-slate-100">
            {request.history.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-700">{entry.action.replace(/_/g, ' ')}</span>
                  <span className="ml-2 text-slate-500">{entry.actor?.fullName}</span>
                  {entry.feedback && <p className="mt-0.5 text-slate-600">{entry.feedback}</p>}
                </div>
                <time className="text-[10px] text-slate-500">{formatEthiopianDate(entry.createdAt, true, language)}</time>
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
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-600">
            {t('Review the monthly requirement summary and choose a Trade Office decision.')}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => { setAction('REJECTED'); setTradeModalStep(1); setActionError(null); }}
              disabled={actionLoading}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <XCircle size={14} /> {t('Reject')}
            </button>
            <button
              type="button"
              onClick={() => { setAction('RETURNED'); setTradeModalStep(1); setActionError(null); }}
              disabled={actionLoading}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <RotateCcw size={14} /> {t('Return for correction')}
            </button>
            <button
              type="button"
              onClick={() => { setAction('APPROVED'); setTradeModalStep(1); setActionError(null); }}
              disabled={actionLoading}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <CheckCircle2 size={14} /> {t('Approve')}
            </button>
          </div>
        </section>
      )}

      {canTradeReview && action && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="trade-decision-modal-title"
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gov-blue">
                {t('Step')} {tradeModalStep} {t('of')} 2
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  action === 'APPROVED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : action === 'RETURNED'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {action === 'APPROVED'
                  ? t('Approve')
                  : action === 'RETURNED'
                  ? t('Return for correction')
                  : t('Reject')}
              </span>
            </div>

            <h2 id="trade-decision-modal-title" className="mt-2 text-base font-bold text-gov-ink">
              {tradeModalStep === 1
                ? t('Step 1: Review Summary & Remarks')
                : t('Step 2: Confirm Trade Decision')}
            </h2>

            {tradeModalStep === 1 ? (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs border border-slate-200">
                  <div>
                    <span className="text-slate-500">{t('Farmers')}:</span>{' '}
                    <span className="font-semibold text-gov-ink">{summary.farmerCount.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{t('Total')}:</span>{' '}
                    <span className="font-semibold text-gov-ink">{summary.totalLiters.toLocaleString()} L</span>
                  </div>
                </div>
                <div>
                  <label htmlFor="review-remarks-modal" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {action === 'APPROVED'
                      ? t('Official remarks (optional)')
                      : t('Official remarks (required, min 5 characters)')}
                  </label>
                  <textarea
                    id="review-remarks-modal"
                    rows={3}
                    value={remarks}
                    onChange={(event) => {
                      setRemarks(event.target.value);
                      if (actionError) setActionError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-gov-blue focus:outline-none"
                    placeholder={t('Enter the reason or official review note')}
                  />
                </div>
                {actionError && <p role="alert" className="text-xs text-red-700">{actionError}</p>}
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => { setAction(null); setActionError(null); }}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {t('Cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (action !== 'APPROVED' && remarks.trim().length < 5) {
                        setActionError(t('Enter an official reason of at least 5 characters.'));
                        return;
                      }
                      setActionError(null);
                      setTradeModalStep(2);
                    }}
                    className="rounded-lg bg-gov-blue px-3 py-2 text-xs font-semibold text-white hover:bg-gov-blueHover"
                  >
                    {t('Next')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <p className="text-xs leading-5 text-slate-600">
                  {action === 'APPROVED'
                    ? t('Approving will authorize fuel allocations for the included farmers and make them ready for station dispensing.')
                    : action === 'RETURNED'
                    ? t('Returning will send this monthly requirement back to Agriculture Office for correction.')
                    : t('Rejecting will close this monthly requirement with your official remarks.')}
                </p>
                <div className="rounded-lg bg-slate-50 p-3 text-xs border border-slate-200 space-y-1">
                  <div>
                    <span className="text-slate-500">{t('Farmers')}:</span>{' '}
                    <span className="font-semibold text-gov-ink">{summary.farmerCount.toLocaleString()}</span>{' '}
                    · <span className="font-semibold text-gov-ink">{summary.totalLiters.toLocaleString()} L</span>
                  </div>
                  {remarks.trim() && (
                    <div className="text-slate-600">
                      <span className="text-slate-500">{t('Remarks')}:</span> {remarks.trim()}
                    </div>
                  )}
                </div>
                {actionError && <p role="alert" className="text-xs text-red-700">{actionError}</p>}
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => { setTradeModalStep(1); setActionError(null); }}
                    disabled={actionLoading}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {t('Back')}
                  </button>
                  <button
                    type="button"
                    onClick={handleTradeDecision}
                    disabled={actionLoading}
                    className="rounded-lg bg-gov-blue px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {actionLoading ? t('Saving…') : t('Confirm decision')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {canAgricultureSubmit && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-600">
            {request
              ? t('The returned monthly request will be updated and resubmitted with one new authoritative snapshot.')
              : t('Review the current summary and farmer breakdown before sending it to Trade Office.')}
          </p>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={actionLoading || summary.farmerCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gov-blue px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Send size={14} /> {request ? t('Correct & resubmit') : t('Submit to Trade')}
          </button>
        </div>
      )}

      {!canTradeReview && !canAgricultureSubmit && request && (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-600">
          {t('This request is read-only in its current status. Trade decisions are available only while it is awaiting review.')}
        </p>
      )}

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="submit-confirm-title" className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h2 id="submit-confirm-title" className="text-base font-bold text-gov-ink">
              {request ? t('Resubmit returned requirement?') : t('Submit monthly requirement?')}
            </h2>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              {request
                ? t('This reuses the same monthly request record and refreshes it from current authoritative farmer data.')
                : t('Trade Office will receive this monthly record and its submitted farmer rows for review.')}
            </p>
            {actionError && <p role="alert" className="mt-3 text-xs text-red-700">{actionError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmOpen(false)} disabled={actionLoading} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">
                {t('Cancel')}
              </button>
              <button type="button" onClick={handleAgricultureSubmit} disabled={actionLoading} className="inline-flex items-center gap-1.5 rounded-lg bg-gov-blue px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                <FileText size={13} /> {actionLoading ? t('Submitting…') : t('Confirm submit')}
              </button>
            </div>
          </div>
        </div>
      )}

      <EditFarmerModal
        farmerId={editingFarmerId}
        onClose={() => setEditingFarmerId(null)}
        onSaved={refreshBuilderData}
      />
    </div>
  );
};

const Summary = ({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) => (
  <div>
    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
    <p className={`mt-1 text-lg font-bold tabular-nums ${accent ? 'text-gov-blue' : 'text-slate-800'}`}>{value}</p>
  </div>
);
