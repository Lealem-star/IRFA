import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import api from '../../services/api';
import { MonthlyRequirementList } from '../../components/requirements/MonthlyRequirementList';
import { FuelRequest } from '../../types';
import { currentEthiopian } from '../../utils/ethiopianCalendar';
import { getRequirementSummary } from '../../utils/monthlyRequirement';

const PAGE_SIZE = 25;

export const IncomingRequestsPage: React.FC = () => {
  const period = useMemo(() => currentEthiopian(), []);
  const [requests, setRequests] = useState<FuelRequest[]>([]);
  const [currentRequest, setCurrentRequest] = useState<FuelRequest | undefined>();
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
      const listTask = api.get('/fuel-requests', {
        params: { page: requestedPage, limit: PAGE_SIZE },
      });
      const currentTask = append
        ? Promise.resolve(null)
        : api.get('/fuel-requests', {
            params: { month: period.month, year: period.year, limit: 5 },
          });
      const [listResponse, currentResponse] = await Promise.all([listTask, currentTask]);
      const pageRequests: FuelRequest[] = listResponse.data.data || [];
      setRequests((previous) => {
        if (!append) return pageRequests;
        const byId = new Map(previous.map((request) => [request.id, request]));
        pageRequests.forEach((request) => byId.set(request.id, request));
        return Array.from(byId.values());
      });
      setPage(requestedPage);
      setTotalPages(listResponse.data.pagination?.totalPages || 1);
      if (currentResponse) {
        const periodRequests: FuelRequest[] = currentResponse.data.data || [];
        const activePeriodRequest =
          periodRequests.find((item) => item.status !== 'REJECTED') || periodRequests[0];
        setCurrentRequest(activePeriodRequest);
      }
    } catch (loadError: any) {
      setError(loadError.response?.data?.message || 'Unable to load incoming monthly requirements.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [period.month, period.year]);

  useEffect(() => {
    loadPage(1, false);
  }, [loadPage]);

  const history = requests.filter((request) => request.id !== currentRequest?.id);
  const currentSummary = currentRequest
    ? getRequirementSummary(currentRequest, currentRequest.snapshot)
    : { farmerCount: 0, dieselLiters: 0, benzeneLiters: 0, totalLiters: 0 };
  const waitingForSubmission = !currentRequest;

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => loadPage(1, false)} className="inline-flex items-center gap-1 font-semibold">
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-slate-500">Loading monthly requirements…</p>
      ) : (
        <>
          {waitingForSubmission && (
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
              The current month’s requirement will appear here after Agriculture submits it. Trade reviews the same submitted record; farmer data is read-only.
            </div>
          )}
          <MonthlyRequirementList
            currentPeriod={period}
            currentRequest={currentRequest}
            currentSummary={currentSummary}
            currentStatusLabel={waitingForSubmission ? 'Awaiting Agriculture' : undefined}
            currentDetailLabel={
              currentRequest && ['SUBMITTED', 'UNDER_REVIEW'].includes(currentRequest.status)
                ? 'Review request'
                : 'View details'
            }
            showCurrentDetails={Boolean(currentRequest)}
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

export default IncomingRequestsPage;
