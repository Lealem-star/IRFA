import React, { useEffect, useState, useMemo } from 'react';
import api from '../../services/api';
import { FuelRequest, AllocationSnapshot } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import {
  CheckCircle2,
  XCircle,
  ArrowLeftRight,
  Eye,
  RefreshCw,
  X,
  AlertCircle,
  Building,
  Fuel,
  MapPin,
  Layers,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  Users,
  Search,
  Activity,
  Calendar,
  FileCheck,
  Loader2,
} from 'lucide-react';
import { formatEthiopianDate, formatPeriod } from '../../utils/ethiopianCalendar';

export const IncomingRequestsPage: React.FC = () => {
  const [requests, setRequests] = useState<FuelRequest[]>([]);
  const [loading, setLoading] = useState(true);

  // Review Modal State
  const [activeReq, setActiveReq] = useState<FuelRequest | null>(null);
  const [activeSnapshot, setActiveSnapshot] = useState<AllocationSnapshot | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [farmerSearch, setFarmerSearch] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Hierarchy expand/collapse state for Trade review
  const [expandedSubCities, setExpandedSubCities] = useState<Record<string, boolean>>({});
  const [expandedKebeles, setExpandedKebeles] = useState<Record<string, boolean>>({});

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const res = await api.get('/fuel-requests');
      if (res.data.success) {
        setRequests(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load incoming requests', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const openReviewModal = async (req: FuelRequest) => {
    setActiveReq(req);
    setActiveSnapshot(req.snapshot || null);
    setReviewRemarks(
      req.reviewRemarks ||
        'Approved following established Bahir Dar municipal fuel station distribution policy and irrigation profile verification.'
    );
    setFarmerSearch('');
    setModalError(null);
    setModalLoading(true);

    try {
      const res = await api.get(`/fuel-requests/${req.id}`);
      if (res.data.success) {
        const fullReq = res.data.request;
        setActiveReq(fullReq);
        if (res.data.snapshot) {
          setActiveSnapshot(res.data.snapshot);

          // Auto-expand sub-cities
          const expSc: Record<string, boolean> = {};
          const expKb: Record<string, boolean> = {};
          res.data.snapshot.administrativeBreakdown?.forEach((sc: any) => {
            expSc[sc.subCityId] = true;
            sc.kebeles?.forEach((kb: any) => {
              expKb[kb.kebeleId || kb.kebeleName] = true;
            });
          });
          setExpandedSubCities(expSc);
          setExpandedKebeles(expKb);
        }
      }
    } catch (err) {
      console.error('Failed to fetch full request details for review', err);
    } finally {
      setModalLoading(false);
    }
  };

  const submitDecision = async (status: 'APPROVED' | 'RETURNED' | 'REJECTED') => {
    if (!activeReq) return;

    if ((status === 'RETURNED' || status === 'REJECTED') && reviewRemarks.trim().length < 5) {
      setModalError(
        `Please provide official remarks (at least 5 characters) when ${
          status === 'RETURNED' ? 'returning for correction' : 'rejecting'
        } the fuel requirement.`
      );
      return;
    }

    setActionLoading(true);
    setModalError(null);

    try {
      const itemDecisions = activeReq.items?.map((it) => ({
        itemId: it.id,
        approvedLiters: status === 'APPROVED' ? Number(it.requestedLiters) : 0,
        itemStatus: status === 'APPROVED' ? 'APPROVED' : status === 'RETURNED' ? 'PENDING' : 'REJECTED',
      }));

      const res = await api.post(`/trade/review-request/${activeReq.id}`, {
        status,
        reviewRemarks: reviewRemarks.trim() || 'Approved following established station distribution policy.',
        itemDecisions,
      });

      if (res.data.success) {
        setActiveReq(null);
        fetchRequests();
      }
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Review decision submission failed');
    } finally {
      setActionLoading(false);
    }
  };

  // Group items by Sub-City -> Kebele for hierarchical view
  const groupedHierarchy = useMemo(() => {
    if (!activeReq?.items) return [];

    const scMap = new Map<string, any>();
    const q = farmerSearch.trim().toLowerCase();

    for (const item of activeReq.items) {
      const f = item.farmer;
      if (!f) continue;

      if (q) {
        const matchesName = f.fullName?.toLowerCase().includes(q);
        const matchesCode = f.farmerCode?.toLowerCase().includes(q);
        const matchesKb = f.kebele?.name?.toLowerCase().includes(q);
        if (!matchesName && !matchesCode && !matchesKb) continue;
      }

      const scId = f.subCityId || f.kebele?.subCityId || 'default-sc';
      const scName = f.subCity?.name || f.kebele?.subCity?.name || 'Sub-City';
      const kbId = f.kebeleId || 'default-kb';
      const kbName = f.kebele?.name || 'Kebele';
      const liters = Number(item.requestedLiters);
      const isBenzene = item.fuelType?.name?.toLowerCase().includes('benz');

      if (!scMap.has(scId)) {
        scMap.set(scId, {
          id: scId,
          name: scName,
          farmerCount: 0,
          dieselLiters: 0,
          benzeneLiters: 0,
          totalLiters: 0,
          kebeles: new Map<string, any>(),
        });
      }

      const scObj = scMap.get(scId);
      scObj.farmerCount++;
      scObj.totalLiters += liters;
      if (isBenzene) scObj.benzeneLiters += liters;
      else scObj.dieselLiters += liters;

      if (!scObj.kebeles.has(kbId)) {
        scObj.kebeles.set(kbId, {
          id: kbId,
          name: kbName,
          farmerCount: 0,
          dieselLiters: 0,
          benzeneLiters: 0,
          totalLiters: 0,
          farmers: [],
        });
      }

      const kbObj = scObj.kebeles.get(kbId);
      kbObj.farmerCount++;
      kbObj.totalLiters += liters;
      if (isBenzene) kbObj.benzeneLiters += liters;
      else kbObj.dieselLiters += liters;

      kbObj.farmers.push({
        id: item.id,
        farmerName: f.fullName,
        farmerCode: f.farmerCode,
        subCityName: scName,
        kebeleName: kbName,
        fuelTypeName: item.fuelType?.name || 'Diesel',
        requestedQuota: liters,
        assignedStation:
          item.authorization?.assignments?.[0]?.fuelStation?.name ||
          (activeSnapshot?.stationDistribution && activeSnapshot.stationDistribution[0]?.stationName) ||
          'Assigned Municipal Station',
      });
    }

    return Array.from(scMap.values()).map((sc) => ({
      ...sc,
      kebeles: Array.from(sc.kebeles.values()),
    }));
  }, [activeReq, farmerSearch, activeSnapshot]);

  const dieselVolumeTotal = useMemo(() => {
    if (!activeReq?.items) return 0;
    return activeReq.items
      .filter((i) => !i.fuelType?.name?.toLowerCase().includes('benz'))
      .reduce((s, i) => s + Number(i.requestedLiters), 0);
  }, [activeReq]);

  const benzeneVolumeTotal = useMemo(() => {
    if (!activeReq?.items) return 0;
    return activeReq.items
      .filter((i) => i.fuelType?.name?.toLowerCase().includes('benz'))
      .reduce((s, i) => s + Number(i.requestedLiters), 0);
  }, [activeReq]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-bold tracking-tight text-gov-ink">Monthly Fuel Requirements</h1>
            <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-gov-blue border border-blue-200">
              Agriculture → Trade Review Queue
            </span>
          </div>
          <p className="text-xs text-gov-muted">
            Inspect, verify, and approve monthly irrigation fuel requirements submitted by the Bahir Dar Agriculture Office.
          </p>
        </div>

        <button
          onClick={fetchRequests}
          disabled={loading}
          className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink text-xs font-semibold px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs shrink-0"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin text-gov-muted' : 'text-gov-muted'} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Monthly Requests Queue Table */}
      <div className="bg-white border border-gov-line rounded-[13px] shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gov-line flex items-center justify-between bg-[#fafbfe]">
          <div className="flex items-center gap-2">
            <FileCheck size={16} className="text-gov-blue" />
            <h3 className="font-bold text-xs text-gov-ink">Incoming Monthly Allocations Queue</h3>
          </div>
          <span className="text-xs text-gov-muted">
            Total Requests: <strong>{requests.length}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#f8fafd] border-b border-gov-line text-gov-muted font-bold uppercase tracking-wider text-[10.5px]">
                <th className="py-3 px-4">Allocation Title / Reference</th>
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-4 text-right">Farmers</th>
                <th className="py-3 px-4 text-right">Diesel Total</th>
                <th className="py-3 px-4 text-right">Benzene Total</th>
                <th className="py-3 px-4 text-right">Total Requested</th>
                <th className="py-3 px-4">Submitted Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gov-line">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gov-muted">
                    <Loader2 size={24} className="animate-spin mx-auto mb-2 text-gov-blue" />
                    <span>Loading incoming monthly allocations...</span>
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gov-muted">
                    <CheckCircle2 size={32} className="mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-gov-ink text-sm">Review Queue Clear</p>
                    <p className="text-xs text-gov-muted mt-0.5">No pending monthly allocations awaiting Trade Office review.</p>
                  </td>
                </tr>
              ) : (
                requests.map((req) => {
                  const dieselLiters =
                    req.items
                      ?.filter((i) => !i.fuelType?.name?.toLowerCase().includes('benz'))
                      .reduce((s, i) => s + Number(i.requestedLiters), 0) ||
                    req.snapshot?.summary?.dieselLitersRequested ||
                    0;

                  const benzeneLiters =
                    req.items
                      ?.filter((i) => i.fuelType?.name?.toLowerCase().includes('benz'))
                      .reduce((s, i) => s + Number(i.requestedLiters), 0) ||
                    req.snapshot?.summary?.benzeneLitersRequested ||
                    0;

                  const monthStr = formatPeriod(req.periodMonth, req.periodYear);
                  const submittedDate = req.submittedAt
                    ? formatEthiopianDate(req.submittedAt)
                    : 'Today';

                  return (
                    <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-gov-ink text-xs">{req.title}</div>
                        <div className="font-mono text-[10px] text-gov-muted mt-0.5">{req.requestNumber}</div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {monthStr}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-slate-800">
                        {req.totalFarmersCount.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-purple-700 font-semibold">
                        {dieselLiters.toLocaleString()} L
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-amber-700 font-semibold">
                        {benzeneLiters.toLocaleString()} L
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#12315B]">
                        {Number(req.totalLitersRequested).toLocaleString()} L
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {submittedDate}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={req.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => openReviewModal(req)}
                          className="bg-gov-blue hover:bg-[#124b9e] text-white px-3.5 py-1.5 rounded-lg font-semibold text-xs transition-colors shadow-2xs"
                        >
                          {['SUBMITTED', 'UNDER_REVIEW'].includes(req.status)
                            ? 'Review Requirement'
                            : 'View Decision'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TRADE REVIEW & AUTHORIZATION WORKSPACE MODAL                              */}
      {/* Organized into 4 Clear Sections per Municipal Workflow                    */}
      {/* ========================================================================= */}
      {activeReq && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-4xl w-full border border-slate-200 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-scaleIn">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-gov-line flex justify-between items-center bg-[#fafbfe]">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-gov-ink m-0">
                    {activeReq.title}
                  </h3>
                  <StatusBadge status={activeReq.status} />
                  <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Auto-Generated
                  </span>
                </div>
                <p className="text-[11px] text-gov-muted m-0 mt-0.5">
                  Ref: <span className="font-mono">{activeReq.requestNumber}</span> • Submitted by {activeReq.submittedBy?.fullName || 'Bahir Dar Agriculture Office'}
                </p>
              </div>
              <button
                onClick={() => setActiveReq(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="m-4 mb-0 bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle size={15} />
                <span>{modalError}</span>
              </div>
            )}

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6 text-xs">
              {/* SECTION 1 — MONTHLY SUMMARY CARDS */}
              <div>
                <h4 className="font-bold text-gov-ink text-xs flex items-center gap-2 mb-3">
                  <Activity size={16} className="text-gov-blue" />
                  <span>Section 1 — Monthly Summary</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-center shadow-2xs">
                    <span className="text-slate-500 text-[10.5px] uppercase font-bold block">1. Total Farmers</span>
                    <b className="text-gov-ink text-lg font-black mt-1 block">
                      {activeReq.totalFarmersCount.toLocaleString()}
                    </b>
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-center shadow-2xs">
                    <span className="text-slate-500 text-[10.5px] uppercase font-bold block">2. Total Diesel</span>
                    <b className="text-purple-700 text-lg font-black mt-1 block">
                      {dieselVolumeTotal.toLocaleString()} L
                    </b>
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-center shadow-2xs">
                    <span className="text-slate-500 text-[10.5px] uppercase font-bold block">3. Total Benzene</span>
                    <b className="text-amber-700 text-lg font-black mt-1 block">
                      {benzeneVolumeTotal.toLocaleString()} L
                    </b>
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-blue-200 bg-blue-50/30 text-center shadow-2xs">
                    <span className="text-gov-blue text-[10.5px] uppercase font-bold block">4. Total Fuel Requested</span>
                    <b className="text-gov-blue text-lg font-black mt-1 block">
                      {Number(activeReq.totalLitersRequested).toLocaleString()} L
                    </b>
                  </div>
                </div>
              </div>

              {/* SECTION 2 — FARMER LIST BY ADMINISTRATIVE HIERARCHY */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  <h4 className="font-bold text-gov-ink text-xs flex items-center gap-2">
                    <Users size={16} className="text-gov-blue" />
                    <span>Section 2 — Detailed Farmer List (Sub-City → Kebele → Farmer)</span>
                  </h4>

                  <div className="relative w-full sm:w-64">
                    <Search size={13} className="absolute left-2.5 top-2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search farmer name or code..."
                      value={farmerSearch}
                      onChange={(e) => setFarmerSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-gov-blue"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {groupedHierarchy.map((sc) => {
                    const isScExp = expandedSubCities[sc.id] ?? true;

                    return (
                      <div key={sc.id} className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                        {/* Sub-City Row */}
                        <div
                          onClick={() => setExpandedSubCities((p) => ({ ...p, [sc.id]: !p[sc.id] }))}
                          className="bg-[#f0f4fa] hover:bg-[#e4ebf5] px-3.5 py-2.5 flex items-center justify-between font-bold text-xs text-[#12315B] cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            {isScExp ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            <span>{sc.name}</span>
                            <span className="font-normal text-slate-600 text-[11px]">
                              ({sc.farmerCount} Farmers • {sc.dieselLiters.toLocaleString()} L Diesel • {sc.benzeneLiters.toLocaleString()} L Benzene • Total: {sc.totalLiters.toLocaleString()} L)
                            </span>
                          </div>
                        </div>

                        {/* Kebeles and Farmers */}
                        {isScExp && (
                          <div className="p-2 space-y-2 bg-white">
                            {sc.kebeles.map((kb: any) => {
                              const isKbExp = expandedKebeles[kb.id] ?? true;

                              return (
                                <div key={kb.id} className="border border-slate-100 rounded-lg overflow-hidden">
                                  {/* Kebele Row */}
                                  <div
                                    onClick={() => setExpandedKebeles((p) => ({ ...p, [kb.id]: !p[kb.id] }))}
                                    className="bg-slate-50 hover:bg-slate-100 px-3 py-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-700 cursor-pointer"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      {isKbExp ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                      <span>{kb.name}</span>
                                      <span className="font-normal text-slate-500">
                                        ({kb.farmerCount} Farmers • {kb.dieselLiters.toLocaleString()} L Diesel • {kb.benzeneLiters.toLocaleString()} L Benzene • {kb.totalLiters.toLocaleString()} L Total)
                                      </span>
                                    </div>
                                  </div>

                                  {/* Farmers Table */}
                                  {isKbExp && (
                                    <table className="w-full text-left text-xs">
                                      <thead>
                                        <tr className="border-y border-slate-100 bg-slate-50/50 text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
                                          <th className="py-1.5 px-3">Farmer Name</th>
                                          <th className="py-1.5 px-3">Farmer Code</th>
                                          <th className="py-1.5 px-3">Fuel Type</th>
                                          <th className="py-1.5 px-3 text-right">Requested Quota</th>
                                          <th className="py-1.5 px-3">Assigned Station</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {kb.farmers.map((f: any) => (
                                          <tr key={f.id} className="hover:bg-slate-50/60">
                                            <td className="py-2 px-3 font-semibold text-slate-800">{f.farmerName}</td>
                                            <td className="py-2 px-3 font-mono text-[11px] text-gov-blue">{f.farmerCode}</td>
                                            <td className="py-2 px-3">
                                              <span className="px-1.5 py-0.2 rounded text-[10px] bg-slate-100 text-slate-700 border border-slate-200">
                                                {f.fuelTypeName}
                                              </span>
                                            </td>
                                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                                              {f.requestedQuota.toLocaleString()} L
                                            </td>
                                            <td className="py-2 px-3 text-slate-600">
                                              <div className="flex items-center gap-1">
                                                <MapPin size={11} className="text-gov-blue shrink-0" />
                                                <span>{f.assignedStation}</span>
                                              </div>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SECTION 3 — STATION DISTRIBUTION SUMMARY */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-gov-ink text-xs flex items-center gap-2">
                    <Fuel size={16} className="text-gov-blue" />
                    <span>Section 3 — Fuel Demand Grouped by Designated Fuel Station</span>
                  </h4>
                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <ShieldCheck size={11} /> Derived from One-Time Administrative Assignment
                  </span>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 font-bold text-[10.5px] text-slate-500 uppercase tracking-wider">
                        <th className="py-2.5 px-3">Fuel Station</th>
                        <th className="py-2.5 px-3">Municipal Location</th>
                        <th className="py-2.5 px-3 text-center">Assigned Farmers</th>
                        <th className="py-2.5 px-3 text-right">Diesel (L)</th>
                        <th className="py-2.5 px-3 text-right">Benzene (L)</th>
                        <th className="py-2.5 px-3 text-right">Total Demand (L)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeSnapshot?.stationDistribution && activeSnapshot.stationDistribution.length > 0 ? (
                        activeSnapshot.stationDistribution.map((st) => (
                          <tr key={st.stationId} className="hover:bg-slate-50/60">
                            <td className="py-2.5 px-3 font-semibold text-slate-800">
                              <div>{st.stationName}</div>
                              <div className="font-mono text-[10px] text-slate-400">{st.stationCode}</div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{st.location}</td>
                            <td className="py-2.5 px-3 text-center font-bold text-gov-blue">{st.farmerCount}</td>
                            <td className="py-2.5 px-3 text-right font-mono text-purple-700">
                              {(st.dieselLiters || 0).toLocaleString()} L
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-amber-700">
                              {(st.benzeneLiters || 0).toLocaleString()} L
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#12315B]">
                              {(st.totalLiters || 0).toLocaleString()} L
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-slate-400 text-xs">
                            Station distribution derived from established municipal assignment policy.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SECTION 4 — TRADE OFFICE DECISION */}
              <div className="space-y-3 bg-[#fafbfe] p-4 rounded-xl border border-gov-line">
                <h4 className="font-bold text-gov-ink text-xs">
                  Section 4 — Trade Office Decision & Authorization
                </h4>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Official Review Remarks (Mandatory if returning or rejecting)
                  </label>
                  <textarea
                    rows={2}
                    value={reviewRemarks}
                    onChange={(e) => setReviewRemarks(e.target.value)}
                    placeholder="Enter official instructions, remarks, or justification..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-gov-blue"
                  />
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200">
                  <div className="text-xs text-slate-600">
                    Total Volume to Authorize:{' '}
                    <b className="text-emerald-700 font-bold">
                      {Number(activeReq.totalLitersRequested).toLocaleString()} Liters
                    </b>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveReq(null)}
                      className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => submitDecision('REJECTED')}
                      className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1 shadow-2xs"
                    >
                      <XCircle size={13} />
                      <span>Reject</span>
                    </button>

                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => submitDecision('RETURNED')}
                      className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1 shadow-2xs"
                    >
                      <ArrowLeftRight size={13} />
                      <span>Return for Correction</span>
                    </button>

                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => submitDecision('APPROVED')}
                      className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                    >
                      <CheckCircle2 size={14} />
                      <span>Approve Monthly Fuel Requirement</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default IncomingRequestsPage;
