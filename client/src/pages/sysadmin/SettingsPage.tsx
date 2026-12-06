import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { SystemSetting } from '../../types';
import { Settings, Save, CheckCircle2, Code2, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export const SettingsPage: React.FC = () => {
  const { t } = useLanguage();
  const [settings, setSettings] = useState<SystemSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [devInfo, setDevInfo] = useState<any>(null);
  const [devLoading, setDevLoading] = useState(false);

  const fetchDeveloperOptions = async () => {
    setDevLoading(true);
    try {
      const res = await api.get('/system/developer-options');
      if (res.data?.success) {
        setDevInfo(res.data.developerOptions);
      }
    } catch {
      // Ignore if unavailable
    } finally {
      setDevLoading(false);
    }
  };

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await api.get('/system/settings');
      if (res.data.success) {
        setSettings(res.data.settings);
      }
    } catch (err) {
      console.error('Failed to load settings', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchDeveloperOptions();
  }, []);

  const handleChange = (key: string, value: string) => {
    setSettings((prev) =>
      prev.map((s) => (s.key === key ? { ...s, value } : s))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedSuccess(false);

    try {
      const res = await api.put('/system/settings', {
        settings: settings.map((s) => ({ key: s.key, value: s.value })),
      });
      if (res.data.success) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      }
    } catch (err) {
      alert(t('Failed to save settings'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gov-ink mb-1 break-words">
            {t('System Configuration')}
          </h1>
          <p className="text-xs text-gov-muted break-words">
            {t('Global system parameters, quota allocation rules and QR format standards')}
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="bg-gov-blue hover:bg-gov-blueHover text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-50"
        >
          <Save size={14} />
          <span>{saving ? t('Saving...') : t('Save Settings')}</span>
        </button>
      </div>

      {savedSuccess && (
        <div className="bg-[#e5f7ef] border border-green-300 text-[#117a54] p-3 rounded-lg text-xs flex items-center gap-2 shadow-xs">
          <CheckCircle2 size={16} />
          <span>{t('System configuration successfully updated and committed to central store.')}</span>
        </div>
      )}

      {/* Form matching prototype */}
      <form onSubmit={handleSave} className="bg-white border border-gov-line rounded-[13px] p-4 sm:p-6 shadow-sm space-y-4 min-w-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {settings.map((setting) => (
            <div key={setting.id} className="space-y-1 min-w-0">
              <label className="block text-xs font-semibold text-[#526177]">
                {setting.key.replace(/_/g, ' ')}
              </label>
              <input
                type="text"
                value={setting.value}
                onChange={(e) => handleChange(setting.key, e.target.value)}
                className="w-full min-w-0 px-3 py-2 border border-gov-line rounded-lg text-xs text-gov-ink bg-white focus:outline-none focus:border-gov-blue font-medium"
              />
              {setting.description && (
                <span className="text-[10px] text-gov-muted block break-words">{setting.description}</span>
              )}
            </div>
          ))}
        </div>
      </form>

      {/* Developer Options (SYSTEM_ADMIN Only) */}
      <section className="bg-white border border-gov-line rounded-[13px] p-4 sm:p-6 shadow-sm space-y-4 min-w-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Code2 size={18} className="text-gov-blue" />
            <div>
              <h2 className="text-sm font-bold text-gov-ink">{t('Developer Options')}</h2>
              <p className="text-[11px] text-gov-muted">
                {t('Technical diagnostics, calendar timezone verification, and runtime controls (System Admin only)')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchDeveloperOptions}
            disabled={devLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-gov-line rounded-lg hover:bg-slate-50 text-gov-ink disabled:opacity-50"
          >
            <RefreshCw size={13} className={devLoading ? 'animate-spin' : ''} />
            {t('Refresh')}
          </button>
        </div>

        {devInfo ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-[10px] font-semibold uppercase text-gov-muted">{t('Environment & Runtime')}</div>
              <div className="font-mono font-bold text-gov-ink mt-1">{devInfo.environment} · {devInfo.nodeVersion}</div>
              <div className="text-[11px] text-gov-muted mt-0.5">{devInfo.platform} · {devInfo.memoryUsageMb} MB RSS</div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-[10px] font-semibold uppercase text-gov-muted">{t('Database Ping & Uptime')}</div>
              <div className="font-mono font-bold text-emerald-700 mt-1">{devInfo.databaseLatencyMs} ms</div>
              <div className="text-[11px] text-gov-muted mt-0.5">{t('Uptime')}: {Math.floor(devInfo.uptimeSeconds / 60)}m</div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-[10px] font-semibold uppercase text-gov-muted">{t('Reporting Timezone')}</div>
              <div className="font-mono font-bold text-gov-ink mt-1">{devInfo.reportingTimezone}</div>
              <div className="text-[11px] text-gov-muted mt-0.5">
                {devInfo.currentEthiopianPeriod.day} {devInfo.currentEthiopianPeriod.monthName} {devInfo.currentEthiopianPeriod.year} EC
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 sm:col-span-2 lg:col-span-3">
              <div className="text-[10px] font-semibold uppercase text-gov-muted">{t('Ethiopian Month UTC Bounds')}</div>
              <div className="font-mono text-[11px] text-gov-ink mt-1 break-all">
                {devInfo.ethiopianMonthBoundsUtc.start} → {devInfo.ethiopianMonthBoundsUtc.nextStart}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-gov-muted">{t('Loading diagnostics...')}</p>
        )}
      </section>
    </div>
  );
};
