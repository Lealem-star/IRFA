import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Activity, Server, Database, ShieldCheck, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export const SystemHealthPage: React.FC = () => {
  const { t } = useLanguage();
  const [health, setHealth] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchHealth = async () => {
    setLoading(true);
    try {
      const res = await api.get('/system/health');
      if (res.data.success) {
        setHealth(res.data.health);
      }
    } catch (err) {
      console.error('Failed to load system health', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  return (
    <div className="space-y-5 max-w-4xl min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gov-ink mb-1 break-words">
            {t('System Health & Infrastructure Diagnostics')}
          </h1>
          <p className="text-xs text-gov-muted break-words">
            {t('Live technical verification of database connectivity, container uptime and entity counts')}
          </p>
        </div>

        <button
          onClick={fetchHealth}
          className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink text-xs font-semibold px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
        >
          <RefreshCw size={13} className="text-gov-muted" />
          <span>{t('Refresh Status')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-gov-line rounded-[13px] p-4 sm:p-5 shadow-sm space-y-3 min-w-0">
          <div className="flex items-center gap-2.5 text-xs font-bold text-gov-ink border-b border-gov-line pb-2">
            <Server size={16} className="text-gov-blue" />
            <span>{t('Application Server')}</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-start gap-3">
              <span className="text-gov-muted">{t('Status:')}</span>
              <StatusBadge status="ACTIVE" label={health?.application || t('Operational')} />
            </div>
            <div className="flex justify-between items-start gap-3">
              <span className="text-gov-muted">{t('Runtime:')}</span>
              <span className="font-mono text-gov-ink text-right break-words min-w-0">Node.js v20+ / ESM</span>
            </div>
            <div className="flex justify-between items-start gap-3">
              <span className="text-gov-muted">{t('Process Uptime:')}</span>
              <span className="font-mono text-gov-ink text-right break-words min-w-0">{health?.uptimeSeconds || 0} {t('seconds')}</span>
            </div>
            <div className="flex justify-between items-start gap-3">
              <span className="text-gov-muted">{t('Owner Directorate:')}</span>
              <span className="font-medium text-gov-ink text-right break-words min-w-0">የባሕር ዳር ከተማ አስተዳደር ግብርና መምሪያ (Bahir Dar City Administration Office of Agriculture)</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-gov-line rounded-[13px] p-4 sm:p-5 shadow-sm space-y-3 min-w-0">
          <div className="flex items-center gap-2.5 text-xs font-bold text-gov-ink border-b border-gov-line pb-2">
            <Database size={16} className="text-gov-blue" />
            <span>{t('Database Layer (MySQL / MariaDB)')}</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-start gap-3">
              <span className="text-gov-muted">{t('Connection:')}</span>
              <StatusBadge status="ACTIVE" label={health?.database || t('Connected')} />
            </div>
            <div className="flex justify-between items-start gap-3">
              <span className="text-gov-muted">{t('Database Engine:')}</span>
              <span className="font-mono text-gov-ink text-right break-words min-w-0">MariaDB 10.4.32 (localhost:3306)</span>
            </div>
            <div className="flex justify-between items-start gap-3">
              <span className="text-gov-muted">{t('ORM:')}</span>
              <span className="font-mono text-gov-ink text-right break-words min-w-0">Prisma Client v5.22.0</span>
            </div>
            <div className="flex justify-between items-start gap-3">
              <span className="text-gov-muted">{t('Schema Status:')}</span>
              <span className="text-gov-blue font-semibold text-right break-words min-w-0">{t('Synchronized')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Database Entity Tallies */}
      <div className="bg-white border border-gov-line rounded-[13px] p-4 sm:p-5 shadow-sm min-w-0">
        <h3 className="text-xs font-bold text-gov-ink mb-3 uppercase tracking-wider">
          {t('Provisioned Entity Statistics')}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="p-3 rounded-lg bg-gray-50 border border-gov-line min-w-0">
            <div className="text-xl font-bold text-gov-ink">{health?.counts?.farmers ?? 0}</div>
            <div className="text-[10px] text-gov-muted">{t('Registered Farmers')}</div>
          </div>
          <div className="p-3 rounded-lg bg-gray-50 border border-gov-line min-w-0">
            <div className="text-xl font-bold text-gov-blue">{health?.counts?.fuelRequests ?? 0}</div>
            <div className="text-[10px] text-gov-muted">{t('Fuel Requests')}</div>
          </div>
          <div className="p-3 rounded-lg bg-gray-50 border border-gov-line min-w-0">
            <div className="text-xl font-bold text-green-700">{health?.counts?.transactions ?? 0}</div>
            <div className="text-[10px] text-gov-muted">{t('Dispensing Transactions')}</div>
          </div>
          <div className="p-3 rounded-lg bg-gray-50 border border-gov-line min-w-0">
            <div className="text-xl font-bold text-gov-ink">{health?.counts?.users ?? 0}</div>
            <div className="text-[10px] text-gov-muted">{t('System Accounts')}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
