import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Send, X } from 'lucide-react';
import { PendingOfflineDispense } from '../../utils/offlineRecordReader';
import { formatEthiopianDate } from '../../utils/ethiopianCalendar';
import { useLanguage } from '../../context/LanguageContext';
import api from '../../services/api';

interface PreservedOfflineRecordsModalProps {
  isOpen: boolean;
  onClose: () => void;
  records: PendingOfflineDispense[];
  storageError: string | null;
  stationName?: string;
  stationId?: string;
}

export const PreservedOfflineRecordsModal: React.FC<PreservedOfflineRecordsModalProps> = ({
  isOpen,
  onClose,
  records,
  storageError,
  stationName,
  stationId,
}) => {
  const { t, language } = useLanguage();
  const [submitting, setSubmitting] = useState(false);
  const [submitSummary, setSubmitSummary] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmitForInvestigation = async () => {
    if (records.length === 0 || submitting || !navigator.onLine) return;
    setSubmitting(true);
    setSubmitError(null);
    setSubmitSummary(null);
    try {
      const batch = records.slice(0, 100).map((r) => ({
        clientTxId: r.clientTxId,
        authorizationId: r.authorizationId,
        farmerId: r.farmerId,
        farmerCode: r.farmerCode,
        farmerName: r.farmerName,
        fuelType: r.fuelType,
        quantityLiters: r.quantityLiters,
        localCreatedAt: r.createdAt,
        localNotes: r.notes,
      }));
      const res = await api.post('/reconciliation/discrepancies/report-historical', { items: batch });
      if (res.data?.summary) {
        const s = res.data.summary;
        setSubmitSummary(
          `${s.created} created, ${s.alreadyReported} already reported, ${s.conflicts} conflicts, ${s.invalid} invalid`
        );
      }
    } catch (err: any) {
      setSubmitError(err.response?.data?.message || t('Failed to submit preserved records for investigation.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="preserved-offline-title"
        className="w-full max-w-2xl rounded-xl bg-white shadow-xl border border-gov-line overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gov-line bg-amber-50/70">
          <div>
            <h2 id="preserved-offline-title" className="text-sm font-bold text-gov-ink">
              {t('Preserved Offline Records (Read-Only)')}
            </h2>
            <p className="text-[11px] text-amber-900 mt-0.5">
              {stationName || stationId || t('Assigned Fuel Station')} ·{' '}
              {t('Historical local records are preserved without synchronization or deletion.')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close')}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-slate-800"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
          {storageError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2"
            >
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{t(storageError)}</span>
            </div>
          )}

          {submitSummary && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>{submitSummary}</span>
            </div>
          )}

          {submitError && (
            <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {submitError}
            </div>
          )}

          {records.length === 0 ? (
            <p className="text-xs text-gov-muted py-8 text-center">
              {t('No preserved offline records on this device.')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {records.map((rec) => (
                <div
                  key={rec.clientTxId}
                  className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/30 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px] tracking-wide uppercase">
                      {t('PROVISIONAL — NOT SERVER-CONFIRMED')}
                    </span>
                    <span className="font-mono text-[11px] text-gov-muted">
                      {rec.clientTxId}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div>
                      <span className="font-bold text-gov-ink">{rec.farmerName}</span>{' '}
                      <span className="font-mono text-gov-blue">({rec.farmerCode})</span>
                    </div>
                    <div className="font-bold text-gov-ink">
                      {rec.fuelType} · {rec.quantityLiters} L
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gov-muted">
                    <span>
                      {t('Device-recorded local time (not server-confirmed)')}:{' '}
                      {formatEthiopianDate(rec.createdAt, true, language)}
                    </span>
                    <span>
                      {t('Station')}: {stationName || stationId || t('Assigned Fuel Station')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-gov-line bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          {records.length > 0 && (
            <button
              type="button"
              onClick={handleSubmitForInvestigation}
              disabled={submitting || !navigator.onLine}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-gov-blue text-white hover:bg-gov-blueHover disabled:opacity-50"
            >
              <Send size={12} />
              {submitting ? t('Submitting...') : t('Submit for Investigation')}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ml-auto px-4 py-1.5 text-xs font-semibold rounded-lg border border-gov-line bg-white text-gov-ink hover:bg-slate-100"
          >
            {t('Close')}
          </button>
        </div>
      </div>
    </div>
  );
};
