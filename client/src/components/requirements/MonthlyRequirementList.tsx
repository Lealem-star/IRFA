import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight, Eye, RefreshCw } from 'lucide-react';
import { FuelRequest } from '../../types';
import { formatEthiopianDate, formatPeriod } from '../../utils/ethiopianCalendar';
import { getRequirementSummary } from '../../utils/monthlyRequirement';
import { StatusBadge } from '../common/StatusBadge';
import { useLanguage } from '../../context/LanguageContext';

export interface MonthlyRequirementListProps {
  title: string;
  currentPeriod: { month: number; year: number };
  currentRequest?: FuelRequest;
  currentSummary: {
    farmerCount: number;
    dieselLiters: number;
    benzeneLiters: number;
    totalLiters: number;
  };
  currentStatusLabel?: string;
  currentDetailLabel?: string;
  showCurrentDetails?: boolean;
  history: FuelRequest[];
  onLoadMore?: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
}

const DetailLink = ({ to, label }: { to: string; label: string }) => {
  const { t } = useLanguage();
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-gov-blue hover:bg-blue-50"
    >
      <Eye size={14} />
      {t(label)}
    </Link>
  );
};

export const MonthlyRequirementList: React.FC<MonthlyRequirementListProps> = ({
  title,
  currentPeriod,
  currentRequest,
  currentSummary,
  currentStatusLabel,
  currentDetailLabel = 'View details',
  showCurrentDetails = true,
  history,
  onLoadMore,
  hasMore = false,
  loadingMore = false,
}) => {
  const { t, language } = useLanguage();
  const currentLabel = formatPeriod(currentPeriod.month, currentPeriod.year, language);
  const currentDetailPath = currentRequest
    ? `/monthly-requirements/${currentRequest.id}`
    : '/monthly-requirements/current';

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gov-blue">
            <CalendarDays size={14} />
            {t('Shared monthly record')}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-gov-ink">{t(title)}</h1>
          <p className="mt-1 text-xs text-gov-muted">
            {t('Agriculture prepares and submits one monthly requirement; Trade reviews that same record.')}
          </p>
        </div>
      </header>

      <section className="rounded-xl border border-blue-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-blue-100 bg-blue-50/60 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gov-blue">{t('Current requirement')}</span>
              <StatusBadge
                status={currentRequest?.status || 'PENDING'}
                label={currentStatusLabel || (currentRequest ? undefined : 'Not submitted')}
              />
            </div>
            <h2 className="mt-1 text-lg font-bold text-gov-ink">{currentLabel}</h2>
            {currentRequest && (
              <p className="mt-0.5 text-[11px] text-slate-500">
                {currentRequest.requestNumber} · {t('Submitted')} {formatEthiopianDate(currentRequest.submittedAt, false, language)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {showCurrentDetails && <DetailLink to={currentDetailPath} label={currentDetailLabel} />}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 px-4 py-4 sm:grid-cols-4 sm:px-5">
          <SummaryValue label={t('Farmers')} value={currentSummary.farmerCount.toLocaleString()} />
          <SummaryValue label={t('Diesel')} value={`${currentSummary.dieselLiters.toLocaleString()} L`} />
          <SummaryValue label={t('Benzene')} value={`${currentSummary.benzeneLiters.toLocaleString()} L`} />
          <SummaryValue label={t('Total')} value={`${currentSummary.totalLiters.toLocaleString()} L`} emphasize />
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-sm font-bold text-gov-ink">{t('Monthly history')}</h2>
            <p className="mt-0.5 text-[11px] text-gov-muted">{t('Previous submissions and decisions')}</p>
          </div>
          <span className="text-[11px] text-slate-500">{history.length} {t('shown')}</span>
        </div>

        {history.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-slate-500">{t('No previous monthly requirements.')}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((request) => {
              const summary = getRequirementSummary(request, request.snapshot);
              const detailPath = `/monthly-requirements/${request.id}`;
              return (
                <article key={request.id} className="grid gap-3 px-4 py-3 hover:bg-slate-50/70 sm:grid-cols-[minmax(150px,1.2fr)_minmax(110px,0.8fr)_repeat(4,minmax(72px,0.65fr))_minmax(135px,1fr)_auto] sm:items-center sm:px-5">
                  <div className="min-w-0">
                    <Link to={detailPath} className="truncate text-xs font-semibold text-gov-ink hover:text-gov-blue">
                      {formatPeriod(request.periodMonth, request.periodYear, language)}
                    </Link>
                    <p className="truncate text-[10px] text-slate-500">{request.requestNumber}</p>
                  </div>
                  <div className="flex items-center gap-2 sm:block">
                    <StatusBadge status={request.status} />
                    <span className="text-[10px] text-slate-500 sm:hidden">{summary.farmerCount} {t('farmers')}</span>
                  </div>
                  <CompactValue label={t('Farmers')} value={summary.farmerCount.toLocaleString()} />
                  <CompactValue label={t('Diesel')} value={`${summary.dieselLiters.toLocaleString()} L`} />
                  <CompactValue label={t('Benzene')} value={`${summary.benzeneLiters.toLocaleString()} L`} />
                  <CompactValue label={t('Total')} value={`${summary.totalLiters.toLocaleString()} L`} bold />
                  <div className="text-[10px] leading-5 text-slate-500">
                    <p>{t('Submitted:')} {formatEthiopianDate(request.submittedAt || request.createdAt, false, language)}</p>
                    {request.reviewedAt && ['APPROVED', 'PARTIALLY_APPROVED'].includes(request.status) && (
                      <p>{t('Approved:')} {formatEthiopianDate(request.reviewedAt, false, language)}</p>
                    )}
                  </div>
                  <Link
                    to={detailPath}
                    aria-label={`${t('View')} ${formatPeriod(request.periodMonth, request.periodYear, language)} ${t('details')}`}
                    className="inline-flex items-center justify-self-end text-xs font-semibold text-gov-blue hover:underline"
                  >
                    {t('Details')} <ChevronRight size={14} />
                  </Link>
                </article>
              );
            })}
          </div>
        )}

        {hasMore && onLoadMore && (
          <div className="border-t border-slate-100 px-4 py-3 text-center">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 text-xs font-semibold text-gov-blue hover:underline disabled:opacity-50"
            >
              <RefreshCw size={13} className={loadingMore ? 'animate-spin' : ''} />
              {loadingMore ? t('Loading…') : t('Load older requirements')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};

const SummaryValue = ({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) => (
  <div>
    <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
    <p className={`mt-0.5 text-base font-bold tabular-nums ${emphasize ? 'text-gov-blue' : 'text-slate-800'}`}>
      {value}
    </p>
  </div>
);

const CompactValue = ({
  label,
  value,
  bold = false,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) => (
  <div className="flex items-center justify-between gap-2 text-xs sm:block">
    <span className="text-[10px] text-slate-500 sm:hidden">{label}</span>
    <span className={bold ? 'font-bold tabular-nums text-gov-ink' : 'tabular-nums text-slate-600'}>
      {value}
    </span>
  </div>
);
