import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { AuditLog } from '../../types';
import { Shield, Search, RefreshCw } from 'lucide-react';
import { formatEthiopianDate } from '../../utils/ethiopianCalendar';
import { useLanguage } from '../../context/LanguageContext';

export const AuditLogsPage: React.FC = () => {
  const { t, language } = useLanguage();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await api.get('/system/audit-logs', {
        params: { action: search || undefined, limit: 50 },
      });
      if (res.data.success) {
        setLogs(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load audit logs', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [search]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gov-ink mb-1">
            {t('Technical Audit Logs')}
          </h1>
          <p className="text-xs text-gov-muted">
            {t('Immutable system logs tracking operational authorizations, QR scans, and security events')}
          </p>
        </div>

        <button
          onClick={fetchLogs}
          className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink text-xs font-semibold px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
        >
          <RefreshCw size={13} className="text-gov-muted" />
          <span>{t('Refresh')}</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white border border-gov-line rounded-[13px] p-3 shadow-sm flex items-center gap-3">
        <div className="relative flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search by action keyword (e.g. LOGIN, DISPENSE, ASSIGN, REJECT)...')}
            className="w-full pl-9 pr-3 py-2 border border-gov-line rounded-lg text-xs text-gov-ink focus:outline-none"
          />
          <Search size={15} className="absolute left-3 top-2.5 text-gov-muted" />
        </div>
      </div>

      {/* Mobile Card List View (Visible on screens < sm) */}
      <div className="block sm:hidden space-y-3">
        {logs.map((log) => (
          <div key={log.id} className="bg-white border border-gov-line rounded-xl p-3.5 shadow-sm space-y-2.5">
            <div className="flex items-start justify-between gap-3 pb-2 border-b border-gray-100">
              <span className="font-mono font-bold text-xs text-gov-blue break-words">{log.action}</span>
              <span className="text-[10px] text-gov-muted font-mono text-right shrink-0">
                {formatEthiopianDate(log.createdAt, true, language)}
              </span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-gov-muted shrink-0">{t('User')}</span>
                <span className="font-semibold text-gov-ink text-right break-words">
                  {log.user ? `${log.user.fullName} (${log.user.username})` : t('System / Anonymous')}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gov-muted shrink-0">{t('Entity')}</span>
                <span className="text-gov-ink text-right break-words">{log.entityType || '—'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gov-muted shrink-0">{t('IP Address')}</span>
                <span className="font-mono text-gov-ink text-right break-all">{log.ipAddress || '127.0.0.1'}</span>
              </div>
            </div>
            <div className="pt-2 border-t border-dashed border-gray-100">
              <div className="text-[10px] font-bold text-gov-muted uppercase tracking-wider mb-1">{t('Audit Details')}</div>
              <div className="text-xs text-gov-ink break-words">{log.details || '—'}</div>
            </div>
          </div>
        ))}
        {logs.length === 0 && !loading && (
          <div className="bg-white border border-gov-line rounded-xl p-6 text-center text-xs text-gov-muted">
            {t('No audit records found.')}
          </div>
        )}
      </div>

      {/* Desktop & Tablet Table (Visible on sm+) */}
      <div className="hidden sm:block bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gov-line bg-gray-50/50">
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('Timestamp')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('User')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('Action')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('Entity')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('Audit Details')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('IP Address')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="p-3 text-gov-muted whitespace-nowrap font-mono text-[11px]">
                    {formatEthiopianDate(log.createdAt, true, language)}
                  </td>
                  <td className="p-3 font-semibold text-gov-ink">
                    {log.user ? `${log.user.fullName} (${log.user.username})` : t('System / Anonymous')}
                  </td>
                  <td className="p-3 font-mono font-bold text-gov-blue">{log.action}</td>
                  <td className="p-3 text-gov-muted">{log.entityType}</td>
                  <td className="p-3 text-gov-ink max-w-xs truncate" title={log.details || ''}>
                    {log.details || '—'}
                  </td>
                  <td className="p-3 font-mono text-gov-muted text-[11px]">{log.ipAddress || '127.0.0.1'}</td>
                </tr>
              ))}
              {logs.length === 0 && !loading && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gov-muted text-xs">
                    {t('No audit records found.')}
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
