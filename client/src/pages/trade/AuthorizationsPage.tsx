import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import api from '../../services/api';
import { FuelAuthorization } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Search, RefreshCw, Layers } from 'lucide-react';

export const AuthorizationsPage: React.FC = () => {
  const { t } = useLanguage();
  const [authorizations, setAuthorizations] = useState<FuelAuthorization[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const fetchAuthorizations = async () => {
    setLoading(true);
    try {
      const res = await api.get('/trade/authorizations', {
        params: { search: search || undefined, status: statusFilter || undefined, limit: 50 },
      });
      if (res.data.success) {
        setAuthorizations(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load authorizations', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuthorizations();
  }, [search, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gov-ink mb-1">
            {t("Fuel Authorizations")}
          </h1>
          <p className="text-xs text-gov-muted">
            {t("Active regional fuel quotas approved by Trade Office with consumption tracking")}
          </p>
        </div>

        <button
          onClick={fetchAuthorizations}
          className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink text-xs font-semibold px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
        >
          <RefreshCw size={13} className="text-gov-muted" />
          <span>{t("Refresh")}</span>
        </button>
      </div>

      {/* Search & Filter */}
      <div className="bg-white border border-gov-line rounded-[13px] p-3 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search by Auth Code, Farmer Name, or Farmer ID...")}
            className="w-full pl-9 pr-3 py-2 border border-gov-line rounded-lg text-xs text-gov-ink focus:outline-none"
          />
          <Search size={15} className="absolute left-3 top-2.5 text-gov-muted" />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full sm:w-auto min-w-0 border border-gov-line rounded-lg px-3 py-2 text-xs text-gov-ink bg-white focus:outline-none"
        >
          <option value="">{t("All Statuses")}</option>
          <option value="ACTIVE">{t("Active")}</option>
          <option value="EXHAUSTED">{t("Exhausted (0 L)")}</option>
          <option value="EXPIRED">{t("Expired")}</option>
          <option value="REVOKED">{t("Revoked")}</option>
        </select>
      </div>

      <div className="block sm:hidden space-y-3">
        {authorizations.map((auth) => (
          <div key={auth.id} className="bg-white border border-gov-line rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-2">
              <div className="min-w-0">
                <div className="font-semibold text-gov-ink font-mono break-all">{auth.authCode}</div>
                <div className="font-semibold text-sm text-gov-ink mt-1">{auth.farmer?.fullName}</div>
                <div className="text-[10px] text-gov-muted">{auth.farmer?.farmerCode}</div>
              </div>
              <StatusBadge status={auth.status} />
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <div>
                <div className="text-[10px] text-gov-muted">{t("Fuel Type")}</div>
                <div className="font-medium text-gov-ink">{auth.fuelType?.name}</div>
              </div>
              <div>
                <div className="text-[10px] text-gov-muted">{t("Assigned Station")}</div>
                <div className="font-medium text-gov-ink break-words">
                  {auth.assignments?.[0]?.fuelStation?.name || t('Unassigned')}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-gov-muted">{t("Authorized Volume")}</div>
                <div className="font-bold text-gov-ink">{auth.authorizedLiters} L</div>
              </div>
              <div>
                <div className="text-[10px] text-gov-muted">{t("Consumed")}</div>
                <div className="text-gov-muted">{auth.consumedLiters} L</div>
              </div>
              <div className="col-span-2">
                <div className="text-[10px] text-gov-muted">{t("Remaining")}</div>
                <div className="font-bold text-gov-blue">{auth.remainingLiters} L</div>
              </div>
            </div>
          </div>
        ))}
        {authorizations.length === 0 && !loading && (
          <div className="bg-white border border-gov-line rounded-xl p-6 text-center text-xs text-gov-muted">
            {t("No authorization records found.")}
          </div>
        )}
      </div>

      {/* Desktop & tablet table */}
      <div className="hidden sm:block bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gov-line bg-gray-50/50">
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t("Auth Ref")}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t("Beneficiary Farmer")}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t("Fuel Type")}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t("Authorized Volume")}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t("Consumed")}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t("Remaining")}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t("Assigned Station")}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t("Status")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {authorizations.map((auth) => (
                <tr key={auth.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="p-3 font-semibold text-gov-ink font-mono">{auth.authCode}</td>
                  <td className="p-3">
                    <div className="font-semibold text-gov-ink">{auth.farmer?.fullName}</div>
                    <div className="text-[10px] text-gov-muted">{auth.farmer?.farmerCode}</div>
                  </td>
                  <td className="p-3 font-medium">{auth.fuelType?.name}</td>
                  <td className="p-3 font-bold text-gov-ink">{auth.authorizedLiters} L</td>
                  <td className="p-3 text-gov-muted">{auth.consumedLiters} L</td>
                  <td className="p-3 font-bold text-gov-blue">{auth.remainingLiters} L</td>
                  <td className="p-3 text-gov-ink font-medium">
                    {auth.assignments?.[0]?.fuelStation?.name || 'Unassigned'}
                  </td>
                  <td className="p-3">
                    <StatusBadge status={auth.status} />
                  </td>
                </tr>
              ))}
              {authorizations.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-gov-muted text-xs">
                    {t("No authorization records found.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
