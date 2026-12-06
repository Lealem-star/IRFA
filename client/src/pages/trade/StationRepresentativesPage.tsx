import React, { useEffect, useState, useMemo } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import api from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import { formatEthiopianDate } from '../../utils/ethiopianCalendar';
import {
  Building2,
  Search,
  RefreshCw,
  UserCheck,
  UserPlus,
  UserX,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  KeyRound,
  X,
  Loader2,
  History,
  Phone,
  MapPin,
  Pencil,
  User as UserIcon,
} from 'lucide-react';

interface StationInfo {
  id: string;
  code: string;
  name: string;
  nameAmharic: string | null;
  company: string | null;
  location: string;
  phone: string | null;
  isActive: boolean;
  transactionCount: number;
  verificationCount: number;
}

interface RepresentativeWithStation {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  fuelStationId: string | null;
  station: StationInfo | null;
}

interface StationWithReps {
  id: string;
  code: string;
  name: string;
  nameAmharic: string | null;
  company: string | null;
  location: string;
  contactPerson: string | null;
  phone: string | null;
  isActive: boolean;
  activeRepresentative: {
    id: string;
    username: string;
    fullName: string;
    email: string | null;
    isActive: boolean;
    lastLoginAt: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;
  representatives: Array<{
    id: string;
    username: string;
    fullName: string;
    email: string | null;
    isActive: boolean;
    lastLoginAt: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  totalRepresentatives: number;
  transactionCount: number;
  verificationCount: number;
}

interface Metrics {
  totalStations: number;
  stationsWithActiveRep: number;
  stationsWithoutRep: number;
  totalInactiveReps: number;
  totalRepresentatives?: number;
  activeRepresentatives?: number;
  inactiveRepresentatives?: number;
}

export const StationRepresentativesPage: React.FC = () => {
  const { language, t } = useLanguage();
  const [representatives, setRepresentatives] = useState<RepresentativeWithStation[]>([]);
  const [stations, setStations] = useState<StationWithReps[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({
    totalStations: 0,
    stationsWithActiveRep: 0,
    stationsWithoutRep: 0,
    totalInactiveReps: 0,
    totalRepresentatives: 0,
    activeRepresentatives: 0,
    inactiveRepresentatives: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'UNASSIGNED_STATIONS'>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [resetPasswordModalOpen, setResetPasswordModalOpen] = useState(false);

  // Selected entity for actions
  const [selectedRep, setSelectedRep] = useState<RepresentativeWithStation | null>(null);

  // Form states
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Create Form
  const [createForm, setCreateForm] = useState({
    fuelStationId: '',
    fullName: '',
    username: '',
    password: '',
    email: '',
    forceReplace: false,
  });

  // Edit Form
  const [editForm, setEditForm] = useState({
    repId: '',
    fullName: '',
    username: '',
    email: '',
    fuelStationId: '',
    isActive: true,
    forceReplace: false,
    reason: '',
  });

  // Reset Password Form
  const [resetPasswordForm, setResetPasswordForm] = useState({
    newPassword: '',
    confirmPassword: '',
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/trade/representatives');
      if (res.data.success) {
        setStations(res.data.stations || []);
        setRepresentatives(res.data.representatives || []);
        setMetrics(res.data.metrics);
      }
    } catch (err: any) {
      console.error('Failed to load representatives:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load station representatives.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered representatives
  const filteredRepresentatives = useMemo(() => {
    return representatives.filter((rep) => {
      // Status filter
      if (statusFilter === 'ACTIVE' && !rep.isActive) return false;
      if (statusFilter === 'INACTIVE' && rep.isActive) return false;

      // Search query
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matchesRep =
          rep.fullName.toLowerCase().includes(q) ||
          rep.username.toLowerCase().includes(q) ||
          (rep.email && rep.email.toLowerCase().includes(q));

        const matchesStation =
          rep.station &&
          (rep.station.name.toLowerCase().includes(q) ||
            rep.station.code.toLowerCase().includes(q) ||
            (rep.station.nameAmharic && rep.station.nameAmharic.toLowerCase().includes(q)) ||
            (rep.station.company && rep.station.company.toLowerCase().includes(q)) ||
            rep.station.location.toLowerCase().includes(q));

        return matchesRep || Boolean(matchesStation);
      }

      return true;
    });
  }, [representatives, statusFilter, search]);

  // Unassigned stations
  const unassignedStations = useMemo(() => {
    return stations.filter((st) => {
      if (st.activeRepresentative) return false;
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        return (
          st.name.toLowerCase().includes(q) ||
          st.code.toLowerCase().includes(q) ||
          (st.nameAmharic && st.nameAmharic.toLowerCase().includes(q)) ||
          (st.company && st.company.toLowerCase().includes(q)) ||
          st.location.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [stations, search]);

  // Open Create Modal
  const handleOpenCreate = (targetStationId?: string) => {
    setCreateForm({
      fuelStationId: targetStationId || (stations[0]?.id ?? ''),
      fullName: '',
      username: '',
      password: '',
      email: '',
      forceReplace: false,
    });
    setFormError(null);
    setCreateModalOpen(true);
  };

  // Submit Create Representative
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitting(true);
    setFormError(null);

    try {
      const res = await api.post('/trade/representatives', {
        ...createForm,
        email: createForm.email ? createForm.email.trim() : undefined,
      });

      if (res.data.success) {
        setCreateModalOpen(false);
        setFeedback({ type: 'success', message: res.data.message });
        await fetchData();
      }
    } catch (err: any) {
      if (err.response?.status === 409) {
        setFormError(err.response.data.message);
      } else {
        setFormError(err.response?.data?.message || 'Failed to register representative');
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (rep: RepresentativeWithStation) => {
    setSelectedRep(rep);
    setEditForm({
      repId: rep.id,
      fullName: rep.fullName,
      username: rep.username,
      email: rep.email || '',
      fuelStationId: rep.fuelStationId || (stations[0]?.id ?? ''),
      isActive: rep.isActive,
      forceReplace: false,
      reason: '',
    });
    setFormError(null);
    setEditModalOpen(true);
  };

  // Submit Edit Representative
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm.repId) return;
    setFormSubmitting(true);
    setFormError(null);

    try {
      const res = await api.put(`/trade/representatives/${editForm.repId}`, {
        fullName: editForm.fullName.trim(),
        email: editForm.email ? editForm.email.trim() : null,
        fuelStationId: editForm.fuelStationId,
        isActive: editForm.isActive,
        forceReplace: editForm.forceReplace,
        reason: editForm.reason.trim() || undefined,
      });

      if (res.data.success) {
        setEditModalOpen(false);
        setFeedback({ type: 'success', message: res.data.message });
        await fetchData();
      }
    } catch (err: any) {
      if (err.response?.status === 409) {
        setFormError(err.response.data.message);
      } else {
        setFormError(err.response?.data?.message || 'Failed to update representative');
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  // Toggle Representative Status (Activate / Deactivate)
  const handleToggleStatus = async (rep: RepresentativeWithStation) => {
    const targetStatus = rep.isActive ? 'INACTIVE' : 'ACTIVE';
    const confirmMsg = rep.isActive
      ? `Deactivate representative ${rep.fullName} (@${rep.username})? They will no longer be able to log in or verify QR coupons.`
      : `Activate representative ${rep.fullName} (@${rep.username})?`;

    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await api.patch(`/trade/representatives/${rep.id}/status`, {
        status: targetStatus,
      });

      if (res.data.success) {
        setFeedback({ type: 'success', message: res.data.message });
        await fetchData();
      }
    } catch (err: any) {
      if (err.response?.status === 409) {
        if (
          window.confirm(
            `${err.response.data.message}\n\nDo you want to force replacement of the current active representative?`
          )
        ) {
          try {
            const forceRes = await api.patch(`/trade/representatives/${rep.id}/status`, {
              status: targetStatus,
              forceReplace: true,
            });
            if (forceRes.data.success) {
              setFeedback({ type: 'success', message: forceRes.data.message });
              await fetchData();
            }
          } catch (retryErr: any) {
            setFeedback({
              type: 'error',
              message: retryErr.response?.data?.message || 'Activation failed',
            });
          }
        }
      } else {
        setFeedback({
          type: 'error',
          message: err.response?.data?.message || 'Failed to update representative status',
        });
      }
    }
  };

  // Open Reset Password Modal
  const handleOpenResetPassword = (rep: RepresentativeWithStation) => {
    setSelectedRep(rep);
    setResetPasswordForm({
      newPassword: '',
      confirmPassword: '',
    });
    setFormError(null);
    setResetPasswordModalOpen(true);
  };

  // Submit Password Reset
  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRep) return;

    if (resetPasswordForm.newPassword !== resetPasswordForm.confirmPassword) {
      setFormError('Passwords do not match');
      return;
    }

    if (resetPasswordForm.newPassword.length < 6) {
      setFormError('Password must be at least 6 characters');
      return;
    }

    setFormSubmitting(true);
    setFormError(null);

    try {
      const res = await api.post(`/trade/representatives/${selectedRep.id}/reset-password`, {
        newPassword: resetPasswordForm.newPassword,
      });

      if (res.data.success) {
        setResetPasswordModalOpen(false);
        setFeedback({ type: 'success', message: res.data.message });
      }
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Failed to reset password');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Helper initials
  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const totalRepCount = metrics.totalRepresentatives ?? representatives.length;
  const activeRepCount = metrics.activeRepresentatives ?? representatives.filter((r) => r.isActive).length;
  const inactiveRepCount = metrics.inactiveRepresentatives ?? representatives.filter((r) => !r.isActive).length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-bold tracking-tight text-gov-ink">{t("Fuel Station Representatives")}</h1>
            <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-gov-blue border border-blue-200">
              Trade Office Authority
            </span>
          </div>
          <p className="text-xs text-gov-muted">
            Directory of authorized station representatives, station assignments, and operational credentials across Bahir Dar.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchData}
            disabled={loading}
            className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink text-xs font-semibold px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin text-gov-muted' : 'text-gov-muted'} />
            <span>{t("Refresh")}</span>
          </button>
          <button
            onClick={() => handleOpenCreate()}
            className="bg-gov-blue hover:bg-[#124b9e] text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 shadow-sm"
          >
            <UserPlus size={14} />
            <span>{t("Register Representative")}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium animate-fadeIn ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 p-0.5">
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Cards Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          title={t("Total Representatives")}
          value={totalRepCount}
          note="Registered station operators"
          icon={<UserIcon size={18} className="text-gov-blue" />}
        />
        <StatCard
          title={t("Active Representatives")}
          value={activeRepCount}
          note="Ready to scan and dispense"
          icon={<UserCheck size={18} className="text-emerald-600" />}
        />
        <StatCard
          title={t("Licensed Stations")}
          value={metrics.totalStations}
          note="Bahir Dar municipal stations"
          icon={<Building2 size={18} />}
        />
        <StatCard
          title={t('Stations Without a Representative')}
          value={metrics.stationsWithoutRep}
          note="Awaiting representative"
          icon={<AlertCircle size={18} className="text-amber-600" />}
        />
      </div>

      {/* Main Directory & Controls */}
      <div className="bg-white border border-gov-line rounded-[13px] shadow-sm overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-4 border-b border-gov-line flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 bg-[#fafbfe]">
          {/* Status Tabs */}
          <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {(
              [
                { key: 'ALL', label: 'All Representatives', count: totalRepCount },
                { key: 'ACTIVE', label: 'Active', count: activeRepCount },
                { key: 'INACTIVE', label: 'Inactive', count: inactiveRepCount },
                { key: 'UNASSIGNED_STATIONS', label: 'Stations Without a Representative', count: metrics.stationsWithoutRep },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setStatusFilter(tab.key)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  statusFilter === tab.key
                    ? 'bg-gov-blue text-white shadow-sm'
                    : 'bg-white text-gov-muted hover:text-gov-ink border border-gov-line'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    statusFilter === tab.key ? 'bg-white/20 text-white' : 'bg-gray-100 text-gov-muted'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <div className="relative min-w-0 w-full sm:max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gov-muted" />
            <input
              type="text"
              placeholder={
                statusFilter === 'UNASSIGNED_STATIONS'
                  ? 'Search station name or code...'
                  : 'Search representative, username, or station...'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gov-line rounded-lg text-gov-ink placeholder-gov-muted focus:outline-none focus:border-gov-blue transition-colors"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gov-muted hover:text-gov-ink"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Directory Tables */}
        {statusFilter !== 'UNASSIGNED_STATIONS' ? (
          /* ================= REPRESENTATIVES VIEW ================= */
          <>
            <div className="block sm:hidden p-3 space-y-3">
              {loading ? (
                <div className="py-12 text-center text-gov-muted">
                  <Loader2 size={24} className="animate-spin mx-auto mb-2 text-gov-blue" />
                  <span>{t("Loading station representatives...")}</span>
                </div>
              ) : filteredRepresentatives.length === 0 ? (
                <div className="py-10 text-center text-gov-muted">
                  <UserIcon size={32} className="mx-auto mb-2 text-slate-300" />
                  <p className="font-medium text-gov-ink text-sm">{t("No representatives match criteria")}</p>
                  <p className="text-xs text-gov-muted mt-0.5">
                    {statusFilter === 'INACTIVE'
                      ? t('There are currently no inactive representative accounts.')
                      : t('Try adjusting your search query or register a new representative.')}
                  </p>
                </div>
              ) : (
                filteredRepresentatives.map((rep) => {
                  const st = rep.station;
                  return (
                    <div key={rep.id} className="bg-white border border-gov-line rounded-xl p-3.5 shadow-2xs space-y-3">
                      <div className="flex items-start gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 text-gov-blue grid place-items-center shrink-0 font-bold text-xs border border-blue-100">
                          {getInitials(rep.fullName)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-gov-ink text-[13px] break-words">{rep.fullName}</div>
                          <div className="text-[10px] font-mono text-gov-muted break-all">@{rep.username}</div>
                          {rep.email && <div className="text-[11px] text-gov-muted mt-0.5 break-all">{rep.email}</div>}
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {t("Registered")}: {formatEthiopianDate(rep.createdAt, false, language)}
                          </div>
                        </div>
                        <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${rep.isActive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                          {t(rep.isActive ? 'Active' : 'Inactive')}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 border-y border-gray-100 py-2 text-xs">
                        <div className="col-span-2">
                          <div className="text-[10px] text-gov-muted">{t("Assigned Fuel Station")}</div>
                          {st ? (
                            <>
                              <div className="font-semibold text-gov-ink break-words">{st.name} <span className="text-[10px] font-mono text-gov-blue">{st.code}</span></div>
                              {st.nameAmharic && <div className="text-[11px] text-gov-muted">{st.nameAmharic}</div>}
                              <div className="text-[11px] text-gov-muted break-words">{st.location}</div>
                            </>
                          ) : (
                            <span className="text-amber-800">{t("Unassigned (No Station)")}</span>
                          )}
                        </div>
                        <div>
                          <div className="text-[10px] text-gov-muted">{t("Station Activity")}</div>
                          {st ? (
                            <div className="text-[11px] text-gov-ink">
                              {st.transactionCount} {t("transactions")} • {st.verificationCount} {t("scans")}
                            </div>
                          ) : <span className="text-slate-400">—</span>}
                        </div>
                        <div>
                          <div className="text-[10px] text-gov-muted">{t("Last login")}</div>
                          <div className="text-[11px] text-gov-ink">
                            {rep.lastLoginAt ? formatEthiopianDate(rep.lastLoginAt, true, language) : t("Never")}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          onClick={() => handleOpenEdit(rep)}
                          title={t("Edit representative details and change assigned fuel station")}
                          className="px-2.5 py-1.5 rounded-lg border border-gov-line bg-white hover:bg-slate-50 text-gov-ink font-medium text-[11px] flex items-center gap-1.5"
                        >
                          <Pencil size={12} className="text-gov-blue" />
                          <span>{t("Edit")}</span>
                        </button>
                        <button
                          onClick={() => handleOpenResetPassword(rep)}
                          title={t("Reset operational password")}
                          className="px-2.5 py-1.5 rounded-lg border border-gov-line bg-white hover:bg-slate-50 text-slate-600 text-[11px] flex items-center gap-1.5"
                        >
                          <KeyRound size={13} />
                          <span>{t("Reset Password")}</span>
                        </button>
                        <button
                          onClick={() => handleToggleStatus(rep)}
                          title={t(rep.isActive ? 'Deactivate representative' : 'Activate representative')}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 ${rep.isActive ? 'border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700' : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700'}`}
                        >
                          {rep.isActive ? <UserX size={13} /> : <UserCheck size={13} />}
                          <span>{t(rep.isActive ? 'Deactivate' : 'Activate')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#f8fafd] border-b border-gov-line text-gov-muted font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">{t("Representative")}</th>
                  <th className="py-3 px-4">{t("Assigned Fuel Station")}</th>
                  <th className="py-3 px-4">{t("Station Activity")}</th>
                  <th className="py-3 px-4">{t("Status")}</th>
                  <th className="py-3 px-4 text-right">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gov-line">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-gov-muted">
                      <Loader2 size={24} className="animate-spin mx-auto mb-2 text-gov-blue" />
                      <span>{t("Loading station representatives...")}</span>
                    </td>
                  </tr>
                ) : filteredRepresentatives.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-gov-muted">
                      <UserIcon size={32} className="mx-auto mb-2 text-slate-300" />
                      <p className="font-medium text-gov-ink text-sm">{t("No representatives match criteria")}</p>
                      <p className="text-xs text-gov-muted mt-0.5">
                        {statusFilter === 'INACTIVE'
                          ? 'There are currently no inactive representative accounts.'
                          : 'Try adjusting your search query or register a new representative.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredRepresentatives.map((rep) => {
                    const st = rep.station;

                    return (
                      <tr key={rep.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Representative Profile */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-start gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-blue-50 text-gov-blue grid place-items-center shrink-0 mt-0.5 font-bold text-xs border border-blue-100">
                              {getInitials(rep.fullName)}
                            </div>
                            <div>
                              <div className="font-semibold text-gov-ink text-[13px] flex items-center gap-1.5">
                                <span>{rep.fullName}</span>
                                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                  @{rep.username}
                                </span>
                              </div>
                              {rep.email && <div className="text-[11px] text-gov-muted mt-0.5">{rep.email}</div>}
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                {t("Registered")}: {formatEthiopianDate(rep.createdAt, false, language)}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Assigned Fuel Station */}
                        <td className="py-3.5 px-4 text-gov-ink">
                          {st ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-[13px] text-gov-ink flex items-center gap-1.5">
                                <span>{st.name}</span>
                                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-blue-50 text-gov-blue font-bold border border-blue-200">
                                  {st.code}
                                </span>
                              </div>
                              {st.nameAmharic && (
                                <div className="text-[11px] text-gov-muted">{st.nameAmharic}</div>
                              )}
                              <div className="text-gov-muted text-[11px] flex items-center gap-1 mt-0.5">
                                <MapPin size={11} className="shrink-0 text-slate-400" />
                                <span className="truncate max-w-[220px]">{st.location}</span>
                              </div>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium">
                              <AlertCircle size={12} className="text-amber-600" />
                              <span>{t("Unassigned (No Station)")}</span>
                            </div>
                          )}
                        </td>

                        {/* Station Activity */}
                        <td className="py-3.5 px-4 text-gov-muted">
                          {st ? (
                            <div className="space-y-1">
                              <div className="text-[11px] text-gov-ink font-medium">
                                {st.transactionCount} transactions • {st.verificationCount} scans
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {t("Last login")}: {rep.lastLoginAt ? formatEthiopianDate(rep.lastLoginAt, true, language) : t("Never")}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4">
                          {rep.isActive ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                              Inactive
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Edit / Change Station Button */}
                            <button
                              onClick={() => handleOpenEdit(rep)}
                              title={t("Edit representative details and change assigned fuel station")}
                              className="px-2.5 py-1.5 rounded-lg border border-gov-line bg-white hover:bg-slate-50 text-gov-ink font-medium text-[11px] flex items-center gap-1.5 transition-colors shadow-2xs"
                            >
                              <Pencil size={12} className="text-gov-blue" />
                              <span>{t("Edit")}</span>
                            </button>

                            {/* Reset Password */}
                            <button
                              onClick={() => handleOpenResetPassword(rep)}
                              title={t("Reset operational password")}
                              className="p-1.5 rounded-lg border border-gov-line bg-white hover:bg-slate-50 text-slate-600 transition-colors"
                            >
                              <KeyRound size={13} />
                            </button>

                            {/* Deactivate / Reactivate */}
                            <button
                              onClick={() => handleToggleStatus(rep)}
                              title={rep.isActive ? 'Deactivate representative' : 'Activate representative'}
                              className={`p-1.5 rounded-lg border transition-colors ${
                                rep.isActive
                                  ? 'border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700'
                                  : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {rep.isActive ? <UserX size={13} /> : <UserCheck size={13} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
          </>
        ) : (
          /* ================= UNASSIGNED STATIONS VIEW ================= */
          <>
            <div className="block sm:hidden p-3 space-y-3">
              <div className="p-3 bg-amber-50/60 border border-amber-200/60 rounded-lg text-amber-900 text-xs flex items-start gap-2">
                <AlertCircle size={15} className="text-amber-700 shrink-0 mt-0.5" />
                <span>{t("These licensed fuel stations currently do not have an active representative assigned. Assign a representative to enable QR coupon verification and fuel dispensing.")}</span>
              </div>
              {unassignedStations.length === 0 ? (
                <div className="py-10 text-center text-gov-muted">
                  <CheckCircle2 size={32} className="mx-auto mb-2 text-emerald-400" />
                  <p className="font-medium text-gov-ink text-sm">{t("All stations have assigned representatives")}</p>
                  <p className="text-xs text-gov-muted mt-0.5">{t("Every licensed station in Bahir Dar has an active representative.")}</p>
                </div>
              ) : (
                unassignedStations.map((st) => (
                  <div key={st.id} className="bg-white border border-gov-line rounded-xl p-3.5 shadow-2xs space-y-3">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 grid place-items-center shrink-0 font-bold text-[11px]">{st.code.split('-')[2] || 'ST'}</div>
                      <div className="min-w-0">
                        <div className="font-semibold text-gov-ink text-[13px] break-words">{st.name}</div>
                        <div className="text-[10px] font-mono text-gov-muted">{st.code}</div>
                        {st.nameAmharic && <div className="text-[11px] text-gov-muted">{st.nameAmharic}</div>}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 border-y border-gray-100 py-2 text-xs">
                      <div>
                        <div className="text-[10px] text-gov-muted">{t("Company & Location")}</div>
                        <div className="font-medium text-gov-ink">{st.company || t('Independent')}</div>
                        <div className="text-gov-muted break-words">{st.location}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-gov-muted">{t("Contact")}</div>
                        <div className="text-gov-ink break-words">{st.phone || '—'}</div>
                      </div>
                      <div className="col-span-2">
                        <div className="text-[10px] text-gov-muted">{t("Status")}</div>
                        <span className="inline-flex mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          {t("Awaiting Representative")}
                        </span>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        onClick={() => handleOpenCreate(st.id)}
                        className="px-3 py-1.5 rounded-lg bg-gov-blue hover:bg-[#124b9e] text-white font-medium text-[11px] flex items-center gap-1 shadow-sm"
                      >
                        <UserPlus size={12} />
                        <span>{t("Assign Representative")}</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="hidden sm:block overflow-x-auto">
            <div className="p-3 bg-amber-50/60 border-b border-amber-200/60 text-amber-900 text-xs flex items-center gap-2">
              <AlertCircle size={15} className="text-amber-700 shrink-0" />
              <span>
                These licensed fuel stations currently do not have an active representative assigned. Assign a representative to enable QR coupon verification and fuel dispensing.
              </span>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#f8fafd] border-b border-gov-line text-gov-muted font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">{t("Station Details")}</th>
                  <th className="py-3 px-4">{t("Company & Location")}</th>
                  <th className="py-3 px-4">{t("Contact")}</th>
                  <th className="py-3 px-4">{t("Status")}</th>
                  <th className="py-3 px-4 text-right">{t("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gov-line">
                {unassignedStations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-gov-muted">
                      <CheckCircle2 size={32} className="mx-auto mb-2 text-emerald-400" />
                      <p className="font-medium text-gov-ink text-sm">{t("All stations have assigned representatives")}</p>
                      <p className="text-xs text-gov-muted mt-0.5">{t("Every licensed station in Bahir Dar has an active representative.")}</p>
                    </td>
                  </tr>
                ) : (
                  unassignedStations.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 grid place-items-center shrink-0 mt-0.5 font-bold text-[11px]">
                            {st.code.split('-')[2] || 'ST'}
                          </div>
                          <div>
                            <div className="font-semibold text-gov-ink text-[13px] flex items-center gap-1.5">
                              <span>{st.name}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                {st.code}
                              </span>
                            </div>
                            {st.nameAmharic && <div className="text-[11px] text-gov-muted">{st.nameAmharic}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-gov-ink">
                        <div className="font-medium">{st.company || 'Independent'}</div>
                        <div className="text-gov-muted text-[11px] flex items-center gap-1 mt-0.5">
                          <MapPin size={11} className="shrink-0 text-slate-400" />
                          <span className="truncate max-w-[200px]">{st.location}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-gov-muted">
                        {st.phone ? (
                          <div className="flex items-center gap-1 text-[11px]">
                            <Phone size={11} className="shrink-0 text-slate-400" />
                            <span>{st.phone}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          Awaiting Representative
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleOpenCreate(st.id)}
                          className="px-3 py-1.5 rounded-lg bg-gov-blue hover:bg-[#124b9e] text-white font-medium text-[11px] flex items-center gap-1 shadow-sm transition-colors ml-auto"
                        >
                          <UserPlus size={12} />
                          <span>{t("Assign Representative")}</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* ==================== EDIT REPRESENTATIVE / CHANGE STATION MODAL ==================== */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-gov-line animate-scaleIn">
            <div className="p-5 border-b border-gov-line flex items-center justify-between bg-[#fafbfe]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-gov-blue grid place-items-center">
                  <Pencil size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-gov-ink">{t("Edit Representative")}</h3>
                  <p className="text-xs text-gov-muted mt-0.5">
                    Update profile details or change assigned fuel station for @{editForm.username}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditModalOpen(false)}
                className="text-gov-muted hover:text-gov-ink p-1 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Station Selection */}
              <div>
                <label className="block font-semibold text-gov-ink mb-1.5">
                  Assigned Fuel Station *
                </label>
                <select
                  value={editForm.fuelStationId}
                  onChange={(e) => setEditForm({ ...editForm, fuelStationId: e.target.value })}
                  required
                  className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                >
                  {stations.map((st) => {
                    const hasOtherRep =
                      st.activeRepresentative && st.activeRepresentative.id !== editForm.repId;
                    return (
                      <option key={st.id} value={st.id}>
                        {st.code} — {st.name} {hasOtherRep ? `(Active: @${st.activeRepresentative?.username})` : ''}
                      </option>
                    );
                  })}
                </select>
                <p className="text-[11px] text-gov-muted mt-1">
                  Selecting a different station transfers this representative to that fuel station.
                </p>
              </div>

              {/* Destination Conflict Notice */}
              {(() => {
                const targetSt = stations.find((s) => s.id === editForm.fuelStationId);
                const hasConflict =
                  targetSt?.activeRepresentative &&
                  targetSt.activeRepresentative.id !== editForm.repId &&
                  editForm.isActive;

                if (hasConflict) {
                  return (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                      <div className="flex items-start gap-2">
                        <ShieldAlert size={16} className="text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">{t("Selected station already has an active representative")}</p>
                          <p className="text-[11px] text-amber-800 mt-0.5">
                            {targetSt.activeRepresentative?.fullName} (@{targetSt.activeRepresentative?.username}) is currently active for {targetSt.name}.
                          </p>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer font-medium pt-1 border-t border-amber-200/60">
                        <input
                          type="checkbox"
                          checked={editForm.forceReplace}
                          onChange={(e) => setEditForm({ ...editForm, forceReplace: e.target.checked })}
                          className="rounded text-gov-blue focus:ring-gov-blue"
                        />
                        <span>{t("Force replacement: Deactivate existing representative at destination station")}</span>
                      </label>
                    </div>
                  );
                }
                return null;
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-gov-ink mb-1">{t("Full Name *")}</label>
                  <input
                    type="text"
                    required
                    value={editForm.fullName}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gov-ink mb-1">{t("Username (Immutable)")}</label>
                  <input
                    type="text"
                    disabled
                    value={editForm.username}
                    className="w-full p-2.5 bg-slate-100 border border-gov-line rounded-lg text-slate-500 font-mono cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-gov-ink mb-1">{t("Email")}</label>
                  <input
                    type="email"
                    placeholder={t("e.g., rep@station.et")}
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gov-ink mb-1">{t("Account Status")}</label>
                  <select
                    value={editForm.isActive ? 'ACTIVE' : 'INACTIVE'}
                    onChange={(e) => setEditForm({ ...editForm, isActive: e.target.value === 'ACTIVE' })}
                    className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                  >
                    <option value="ACTIVE">{t("Active (Can verify coupons & dispense)")}</option>
                    <option value="INACTIVE">{t("Inactive (Suspended / Deactivated)")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gov-ink mb-1">{t("Update Notes (Optional)")}</label>
                <input
                  type="text"
                  placeholder={t("e.g., Updated contact email or transferred station assignment")}
                  value={editForm.reason}
                  onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                  className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                />
              </div>

              <div className="pt-3 border-t border-gov-line flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gov-line bg-white hover:bg-gray-50 text-gov-ink font-semibold"
                >
                  {t("Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-4 py-2 rounded-lg bg-gov-blue hover:bg-[#124b9e] text-white font-semibold flex items-center gap-1.5 shadow-sm"
                >
                  {formSubmitting && <Loader2 size={13} className="animate-spin" />}
                  <span>{t("Save Changes")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== CREATE REPRESENTATIVE MODAL ==================== */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-gov-line animate-scaleIn">
            <div className="p-5 border-b border-gov-line flex items-center justify-between bg-[#fafbfe]">
              <div>
                <h3 className="font-bold text-base text-gov-ink">{t("Register Station Representative")}</h3>
                <p className="text-xs text-gov-muted mt-0.5">
                  {t('Create an operational Fuel Station Representative account for fuel authorization verification.')}
                </p>
              </div>
              <button
                onClick={() => setCreateModalOpen(false)}
                className="text-gov-muted hover:text-gov-ink p-1 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Station Select */}
              <div>
                <label className="block font-semibold text-gov-ink mb-1.5">{t("Fuel Station *")}</label>
                <select
                  value={createForm.fuelStationId}
                  onChange={(e) => setCreateForm({ ...createForm, fuelStationId: e.target.value })}
                  required
                  className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                >
                  {stations.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.code} — {st.name} {st.activeRepresentative ? `(Current: @${st.activeRepresentative.username})` : '(No rep)'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Conflict Notice if Station Has Active Rep */}
              {(() => {
                const targetSt = stations.find((s) => s.id === createForm.fuelStationId);
                if (targetSt?.activeRepresentative) {
                  return (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                      <div className="flex items-start gap-2">
                        <ShieldAlert size={16} className="text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">{t("Station already has an active representative")}</p>
                          <p className="text-[11px] text-amber-800 mt-0.5">
                            {targetSt.activeRepresentative.fullName} (@{targetSt.activeRepresentative.username}) is currently active.
                          </p>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer font-medium pt-1 border-t border-amber-200/60">
                        <input
                          type="checkbox"
                          checked={createForm.forceReplace}
                          onChange={(e) => setCreateForm({ ...createForm, forceReplace: e.target.checked })}
                          className="rounded text-gov-blue focus:ring-gov-blue"
                        />
                        <span>{t("Force replacement: Deactivate existing representative upon creation")}</span>
                      </label>
                    </div>
                  );
                }
                return null;
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-gov-ink mb-1">{t("Full Name *")}</label>
                  <input
                    type="text"
                    required
                    placeholder={t("e.g., Abebe Kebede")}
                    value={createForm.fullName}
                    onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                    className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gov-ink mb-1">{t("Username *")}</label>
                  <input
                    type="text"
                    required
                    placeholder={t("e.g., rep_tana")}
                    value={createForm.username}
                    onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                    className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-gov-ink mb-1">{t("Password *")}</label>
                  <input
                    type="password"
                    required
                    placeholder={t("Minimum 6 characters")}
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gov-ink mb-1">{t("Email (Optional)")}</label>
                  <input
                    type="email"
                    placeholder={t("e.g., rep@station.et")}
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gov-line flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gov-line bg-white hover:bg-gray-50 text-gov-ink font-semibold"
                >
                  {t("Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-4 py-2 rounded-lg bg-gov-blue hover:bg-[#124b9e] text-white font-semibold flex items-center gap-1.5 shadow-sm"
                >
                  {formSubmitting && <Loader2 size={13} className="animate-spin" />}
                  <span>{t("Register Representative")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== RESET PASSWORD MODAL ==================== */}
      {resetPasswordModalOpen && selectedRep && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-gov-line animate-scaleIn">
            <div className="p-5 border-b border-gov-line flex items-center justify-between bg-[#fafbfe]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-gov-blue grid place-items-center">
                  <KeyRound size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-gov-ink">{t("Reset Password")}</h3>
                  <p className="text-xs text-gov-muted mt-0.5">@{selectedRep.username} ({selectedRep.fullName})</p>
                </div>
              </div>
              <button
                onClick={() => setResetPasswordModalOpen(false)}
                className="text-gov-muted hover:text-gov-ink p-1 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-gov-ink mb-1">{t("New Password *")}</label>
                <input
                  type="password"
                  required
                  placeholder={t("Minimum 6 characters")}
                  value={resetPasswordForm.newPassword}
                  onChange={(e) => setResetPasswordForm({ ...resetPasswordForm, newPassword: e.target.value })}
                  className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                />
              </div>

              <div>
                <label className="block font-semibold text-gov-ink mb-1">{t("Confirm New Password *")}</label>
                <input
                  type="password"
                  required
                  placeholder={t("Repeat new password")}
                  value={resetPasswordForm.confirmPassword}
                  onChange={(e) => setResetPasswordForm({ ...resetPasswordForm, confirmPassword: e.target.value })}
                  className="w-full p-2.5 bg-white border border-gov-line rounded-lg text-gov-ink focus:outline-none focus:border-gov-blue"
                />
              </div>

              <div className="pt-3 border-t border-gov-line flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setResetPasswordModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gov-line bg-white hover:bg-gray-50 text-gov-ink font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-4 py-2 rounded-lg bg-gov-blue hover:bg-[#124b9e] text-white font-semibold flex items-center gap-1.5 shadow-sm"
                >
                  {formSubmitting && <Loader2 size={13} className="animate-spin" />}
                  <span>{t("Update Password")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
