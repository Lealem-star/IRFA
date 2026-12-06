import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { VerificationResultData, FuelTransaction } from '../../types';
import { ScannerCameraView } from './scanner/ScannerCameraView';
import { ScannerAuthorizedView } from './scanner/ScannerAuthorizedView';
import { ScannerRejectedView } from './scanner/ScannerRejectedView';
import { ScannerDispenseView } from './scanner/ScannerDispenseView';
import { ScannerReceiptView } from './scanner/ScannerReceiptView';
import { Loader2, Wifi, WifiOff } from 'lucide-react';
import { resolveBlockGuidance } from '../../utils/blockGuidance';
import { useLanguage } from '../../context/LanguageContext';
import {
  canAttemptPhysicalDispense,
  loadOfflineRoster,
  loadPreservedOfflineRecordsSafe,
  OFFLINE_DISPENSE_DISABLED_MESSAGE,
  PendingOfflineDispense,
  refreshStationOfflineRoster,
} from '../../utils/offlineStationStore';
import { PreservedOfflineRecordsModal } from '../../components/station/PreservedOfflineRecordsModal';

export type StationWorkflowStep =
  | 'SCANNING'
  | 'VERIFYING'
  | 'AUTHORIZED'
  | 'REJECTED'
  | 'DISPENSING'
  | 'RECEIPT';

export const ScannerPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useLanguage();

  // Workflow Step State Machine
  const [step, setStep] = useState<StationWorkflowStep>('SCANNING');

  // Verification Data
  const [verifiedData, setVerifiedData] = useState<VerificationResultData | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [rejectionCode, setRejectionCode] = useState<string | null>(null);
  const [attemptedCode, setAttemptedCode] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState<boolean>(false);

  // Dispensing & Transaction Data
  const [isDispenseSubmitting, setIsDispenseSubmitting] = useState<boolean>(false);
  const [dispenseError, setDispenseError] = useState<string | null>(null);
  const [receiptData, setReceiptData] = useState<FuelTransaction | null>(null);
  const [remainingAfter, setRemainingAfter] = useState<number>(0);

  const stationId = user?.fuelStationId || user?.fuelStation?.id || '';
  const stationName = user?.fuelStation?.name || 'Tana Energy Fuel Station';
  const stationCode = user?.fuelStation?.code || 'BD-ST-01';

  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);
  const [preservedRecords, setPreservedRecords] = useState<PendingOfflineDispense[]>([]);
  const [preservedStorageError, setPreservedStorageError] = useState<string | null>(null);
  const [isPreservedModalOpen, setIsPreservedModalOpen] = useState(false);

  const refreshQueueCount = useCallback(async () => {
    if (!stationId) return;
    const res = await loadPreservedOfflineRecordsSafe(stationId);
    setPreservedRecords(res.records);
    setPreservedStorageError(res.storageError);
  }, [stationId]);

  useEffect(() => {
    refreshQueueCount();
    if (stationId && navigator.onLine) {
      refreshStationOfflineRoster(stationId).catch(() => {});
    }

    const onOnline = () => {
      setIsOnline(true);
      if (stationId) {
        refreshStationOfflineRoster(stationId).catch(() => {});
      }
    };
    const onOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [stationId, refreshQueueCount]);

  const verifyOffline = async (codeToVerify: string): Promise<boolean> => {
    if (!stationId) return false;
    const cache = await loadOfflineRoster(stationId);
    if (!cache) {
      setRejectionReason(t('Offline mode: no cached station roster available. Connect once online to cache farmers.'));
      setRejectionCode('OFFLINE_NO_CACHE');
      setStep('REJECTED');
      return true;
    }

    const entry = cache.items.find(
      (i) => i.qrToken === codeToVerify || i.cardSerialNumber === codeToVerify
    );
    if (!entry) {
      setRejectionReason(t('Farmer card not found in cached station roster.'));
      setRejectionCode('OFFLINE_NOT_FOUND');
      setStep('REJECTED');
      return true;
    }

    const pending = preservedRecords;
    const pendingByAuth = new Map<string, number>();
    for (const p of pending) {
      pendingByAuth.set(p.authorizationId, (pendingByAuth.get(p.authorizationId) || 0) + p.quantityLiters);
    }

    const adjustedAuths = entry.availableAuthorizations
      .map((a) => {
        const queued = pendingByAuth.get(a.id) || 0;
        const rem = Math.max(0, a.remainingLiters - queued);
        const monthlyRem = Math.max(0, a.monthlyRemainingLiters - queued);
        return {
          ...a,
          remainingLiters: rem,
          monthlyRemainingLiters: monthlyRem,
          verificationToken: 'OFFLINE_CACHED',
        };
      })
      .filter((a) => a.remainingLiters > 0 && a.monthlyRemainingLiters > 0);

    if (adjustedAuths.length === 0) {
      setRejectionReason(t('Offline mode: cached quota exhausted for this farmer.'));
      setRejectionCode('QUOTA_EXHAUSTED');
      setStep('REJECTED');
      return true;
    }

    setVerifiedData({
      farmer: entry.farmer as any,
      authorization: adjustedAuths[0] as any,
      availableAuthorizations: adjustedAuths as any,
    });
    setRejectionCode(null);
    setStep('AUTHORIZED');
    return true;
  };

  // Execute verification against existing backend endpoint (with offline fallback)
  const executeVerification = async (codeToVerify: string) => {
    if (!codeToVerify.trim()) return;
    const trimmed = codeToVerify.trim();

    setAttemptedCode(trimmed);
    setIsVerifying(true);
    setStep('VERIFYING');

    if (!navigator.onLine) {
      await verifyOffline(trimmed);
      setIsVerifying(false);
      return;
    }

    try {
      const res = await api.post('/verification/verify', {
        qrTokenOrCode: trimmed,
      });

      if (res.data.success && res.data.verified) {
        setVerifiedData(res.data.data);
        setRejectionCode(null);
        setStep('AUTHORIZED');
      } else {
        setRejectionReason(res.data.rejectionReason ? res.data.rejectionReason : t('Record not eligible for fuel access.'));
        setRejectionCode(res.data.code || null);
        setStep('REJECTED');
      }
    } catch (err: any) {
      if (!err.response) {
        await verifyOffline(trimmed);
      } else {
        const reason =
          err.response?.data?.rejectionReason ||
          err.response?.data?.message ||
          t('Verification failed: Record not recognized or ineligible.');
        setRejectionReason(reason);
        setRejectionCode(err.response?.data?.code || null);
        setStep('REJECTED');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  // Execute dispensing transaction (server-verified online only)
  const executeDispense = async (quantityLiters: number, notes: string) => {
    if (!verifiedData) return;
    if (isDispenseSubmitting) return; // Guard against concurrent button clicks

    if (
      !canAttemptPhysicalDispense({
        isOnline: navigator.onLine,
        verificationToken: verifiedData.authorization.verificationToken,
      })
    ) {
      setDispenseError(t(OFFLINE_DISPENSE_DISABLED_MESSAGE));
      return;
    }

    setIsDispenseSubmitting(true);
    setDispenseError(null);

    try {
      const res = await api.post('/transactions/dispense', {
        authorizationId: verifiedData.authorization.id,
        quantityLiters,
        notes,
        verificationToken: verifiedData.authorization.verificationToken,
      });

      if (res.data.success) {
        setReceiptData(res.data.receipt);
        setRemainingAfter(res.data.remainingBalance);
        setStep('RECEIPT');
      }
    } catch (err: any) {
      const rawMsg =
        !err.response
          ? t(OFFLINE_DISPENSE_DISABLED_MESSAGE)
          : err.response?.data?.message || t('Dispensing transaction failed. Please retry.');
      const code = err.response?.data?.code;
      const g = resolveBlockGuidance(code, rawMsg);
      setDispenseError(`${g.reasonAm} (${g.responsibleOfficeAm}) — ${rawMsg}`);
    } finally {
      setIsDispenseSubmitting(false);
    }
  };

  // Reset all state to immediately start scanning the next farmer
  const resetToNextFarmer = () => {
    setVerifiedData(null);
    setRejectionReason(null);
    setRejectionCode(null);
    setAttemptedCode('');
    setDispenseError(null);
    setReceiptData(null);
    setRemainingAfter(0);
    setStep('SCANNING');
  };

  return (
    <div
      className={`w-full flex-1 flex flex-col min-w-0 ${
        step === 'SCANNING' ? 'bg-slate-950 h-full' : 'bg-gov-bg min-h-full py-4 sm:py-6 overflow-y-auto'
      }`}
    >
      {/* Offline Reference / Pending Queue Notice */}
      {(!isOnline || preservedRecords.length > 0 || preservedStorageError) && (
        <div
          className={`px-3 py-1.5 text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 ${
            isOnline ? 'bg-amber-50 text-amber-900 border-b border-amber-200' : 'bg-rose-900 text-white'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
            {!isOnline
              ? t('Offline Mode: Cached roster is read-only. Dispensing requires an active server connection.')
              : preservedStorageError
              ? t(preservedStorageError)
              : `${preservedRecords.length} ${t('existing unconfirmed offline record(s) preserved locally')}`}
          </span>
          {(preservedRecords.length > 0 || preservedStorageError) && (
            <button
              type="button"
              onClick={() => setIsPreservedModalOpen(true)}
              className="px-2 py-0.5 rounded bg-white/90 text-amber-900 text-[10px] font-semibold border border-amber-300 hover:bg-white"
            >
              {t('View Preserved Records')}
            </button>
          )}
        </div>
      )}
      {/* 1. STEP: SCANNING (Camera View) */}
      {step === 'SCANNING' && (
        <ScannerCameraView
          stationName={stationName}
          stationCode={stationCode}
          onScanSuccess={executeVerification}
          onExit={() => navigate('/dashboard')}
        />
      )}

      {/* 2. STEP: VERIFYING (Clean Full-Screen Loading HUD) */}
      {step === 'VERIFYING' && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center min-h-[460px]">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 mb-4 shadow-sm animate-pulse">
            <Loader2 size={32} className="animate-spin text-blue-600" />
          </div>
          <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            {t('Verifying Farmer Identity & Quota...')}
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-[280px]">
            {t('Checking 8-step compliance rules against Bahir Dar Agriculture central ledger.')}
          </p>
          <div className="mt-3 px-3 py-1 bg-slate-100 rounded-full text-[11px] font-mono text-slate-600">
            {attemptedCode}
          </div>
        </div>
      )}

      {/* 3. STEP: AUTHORIZED (Dedicated Success Screen) */}
      {step === 'AUTHORIZED' && verifiedData && (
        <ScannerAuthorizedView
          data={verifiedData}
          onSelectAuthorization={(selectedAuth) => {
            setVerifiedData((prev) => (prev ? { ...prev, authorization: selectedAuth } : prev));
          }}
          onContinueToDispense={() => setStep('DISPENSING')}
          onCancelScan={resetToNextFarmer}
          onExit={() => navigate('/dashboard')}
        />
      )}

      {/* 4. STEP: REJECTED (Dedicated Rejection Screen) */}
      {step === 'REJECTED' && (
        <ScannerRejectedView
          rejectionReason={rejectionReason || t('Fuel request rejected by system.')}
          rejectionCode={rejectionCode}
          attemptedCode={attemptedCode}
          onScanAnother={resetToNextFarmer}
          onExit={() => navigate('/dashboard')}
        />
      )}

      {/* 5. STEP: DISPENSING (Dedicated Dispensing Form) */}
      {step === 'DISPENSING' && verifiedData && (
        <ScannerDispenseView
          data={verifiedData}
          onSubmitDispense={executeDispense}
          onCancel={() => setStep('AUTHORIZED')}
          isSubmitting={isDispenseSubmitting}
          submissionError={dispenseError}
        />
      )}

      {/* 6. STEP: RECEIPT (Dedicated Official Receipt Screen) */}
      {step === 'RECEIPT' && receiptData && (
        <ScannerReceiptView
          receipt={receiptData}
          remainingLiters={remainingAfter}
          operatorUsername={user?.username}
          onScanNext={resetToNextFarmer}
          onExit={() => navigate('/dashboard')}
        />
      )}

      <PreservedOfflineRecordsModal
        isOpen={isPreservedModalOpen}
        onClose={() => setIsPreservedModalOpen(false)}
        records={preservedRecords}
        storageError={preservedStorageError}
        stationName={stationName}
        stationId={stationId}
      />
    </div>
  );
};
