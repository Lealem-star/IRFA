import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import api from '../../services/api';
import { MonthlyRequirementList } from '../../components/requirements/MonthlyRequirementList';
import { FuelRequest } from '../../types';
import { currentEthiopian } from '../../utils/ethiopianCalendar';
import { getRequirementSummary } from '../../utils/monthlyRequirement';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useLanguage } from '../../context/LanguageContext';

const PAGE_SIZE = 25;

interface BuilderSummary {
  totalEligibleFarmers: number;
  totalFuelDemandLiters: number;
  totalDieselLiters: number;
  totalBenzeneLiters: number;
  blockedCount?: number;
}

interface BuilderResponse {
  summary: BuilderSummary;
  blockedFarmers?: Array<{
    farmerId: string;
    farmerCode: string;
    fullName: string;
    subCityName: string;
    kebeleName: string;
    reason: string;
  }>;
}

export const RequestsPage: React.FC = () => {
  const { t } = useLanguage();
  const period = useMemo(() => currentEthiopian(), []);
  const [requests, setRequests] = useState<FuelRequest[]>([]);
  const [currentRequest, setCurrentRequest] = useState<FuelRequest | undefined>();
  const [builderSummary, setBuilderSummary] = useState<BuilderSummary | null>(null);
  const [blockedCount, setBlockedCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadPage = useCallback(async (requestedPage: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else {
      setLoading(true);
      setError(null);
    }

    try {
      const requestParams = { page: requestedPage, limit: PAGE_SIZE };
      const tasks: Promise<any>[] = [
        api.get('/fuel-requests', { params: requestParams }),
      ];
      if (!append) {
        tasks.push(
          api.get('/fuel-requests', {
            params: { month: period.month, year: period.year, limit: 5 },
          }),
          api.get('/fuel-requests/builder-data', {
            params: { month: period.month, year: period.year },
          }),
        );
      }

      const [listResponse, currentResponse, builderResponse] = await Promise.all(tasks);
      const pageRequests: FuelRequest[] = listResponse.data.data || [];
      setRequests((previous) => {
        if (!append) return pageRequests;
        const byId = new Map(previous.map((request) => [request.id, request]));
        pageRequests.forEach((request) => byId.set(request.id, request));
        return Array.from(byId.values());
      });
      setPage(requestedPage);
      setTotalPages(listResponse.data.pagination?.totalPages || 1);

      if (!append) {
        const periodRequests: FuelRequest[] = currentResponse.data.data || [];
        const activePeriodRequest = periodRequests.find((item) => item.status !== 'REJECTED');
        setCurrentRequest(activePeriodRequest);
        const builder: BuilderResponse = builderResponse.data.data;
        setBuilderSummary(builder?.summary || null);
        setBlockedCount(builder?.blockedFarmers?.length || builder?.summary?.blockedCount || 0);
      }
    } catch (loadError: any) {
      setError(loadError.response?.data?.message || t('Unable to load monthly requirements.'));
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [period.month, period.year]);

  useEffect(() => {
    loadPage(1, false);
  }, [loadPage]);

  const currentSummary =
    currentRequest && currentRequest.status !== 'RETURNED'
      ? getRequirementSummary(currentRequest, currentRequest.snapshot)
      : {
          farmerCount: builderSummary?.totalEligibleFarmers || 0,
          dieselLiters: builderSummary?.totalDieselLiters || 0,
          benzeneLiters: builderSummary?.totalBenzeneLiters || 0,
          totalLiters: builderSummary?.totalFuelDemandLiters || 0,
        };

  const history = requests.filter((request) => request.id !== currentRequest?.id);

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => loadPage(1, false)} className="inline-flex items-center gap-1 font-semibold">
            <RefreshCw size={13} /> {t('Retry')}
          </button>
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-slate-500">{t('Loading monthly requirements…')}</p>
      ) : (
        <>
          {currentRequest?.status === 'RETURNED' && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-amber-900">
                <StatusBadge status="RETURNED" />
                <span>{t('Trade returned this month’s requirement. Correct farmer records, then open the current requirement to resubmit.')}</span>
              </div>
            </div>
          )}
          {(!currentRequest || currentRequest.status === 'RETURNED') && blockedCount > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-0.5">
              <p className="font-bold">
                {t(`${blockedCount} farmer(s) excluded`)}
              </p>
              <p>
                <span className="font-semibold">{t('Concerned office (Agriculture Department):')}</span> {t('Open the list to review and correct records')} <strong>{t('Prepare & submit')}</strong>
              </p>
            </div>
          )}
          <MonthlyRequirementList
            title="Monthly Fuel Requests"
            currentPeriod={period}
            currentRequest={currentRequest}
            currentSummary={currentSummary}
            currentStatusLabel={currentRequest ? undefined : t('Ready to prepare')}
            currentDetailLabel={
              currentRequest?.status === 'RETURNED'
                ? t('Correct & resubmit')
                : currentRequest
                  ? t('View details')
                  : t('Prepare & submit')
            }
            history={history}
            hasMore={page < totalPages}
            loadingMore={loadingMore}
            onLoadMore={() => loadPage(page + 1, true)}
          />
        </>
      )}
    </div>
  );
};

export default RequestsPage;
