import React, { useEffect, useState, useMemo } from 'react';
import api from '../../services/api';
import {
  FuelRequest,
  BuilderSubCity,
  BuilderKebele,
  BuilderFarmer,
  AllocationSnapshot,
} from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import {
  Sprout,
  FileText,
  FileSpreadsheet,
  Send,
  Users,
  Fuel,
  Activity,
  Search,
  Filter,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  X,
  Clock,
  Printer,
  RefreshCw,
  Eye,
  Layers,
  Building2,
  MapPin,
  Calendar,
  History,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  ETHIOPIAN_MONTHS,
  currentEthiopian,
  ethiopianYearChoices,
  formatEthiopianDate,
  formatPeriod,
} from '../../utils/ethiopianCalendar';
import { downloadExcel } from '../../utils/excel';

export const RequestsPage: React.FC = () => {
  const { user } = useAuth();

  const today = currentEthiopian();
  const [selectedMonth, setSelectedMonth] = useState<number>(today.month);
  const [selectedYear, setSelectedYear] = useState<number>(today.year);

  // Data Loading States
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Authoritative Builder Data for Selected Period
  const [builderData, setBuilderData] = useState<{
    title: string;
    periodMonth: number;
    periodYear: number;
    periodName: string;
    summary: {
      totalEligibleFarmers: number;
      totalFuelDemandLiters: number;
      totalDieselLiters: number;
      totalBenzeneLiters: number;
      alreadySubmittedCount: number;
      availableCount: number;
      blockedCount?: number;
    };
    blockedFarmers?: Array<{
      farmerId: string;
      farmerCode: string;
      fullName: string;
      kebeleName: string;
      subCityName: string;
      reason: string;
    }>;
    subCities: BuilderSubCity[];
    stationSummary: any[];
    existingRequests: any[];
  } | null>(null);

  // Past Requests List
  const [requests, setRequests] = useState<FuelRequest[]>([]);

  // Search & Filter state for Detailed Farmer List
  const [farmerSearch, setFarmerSearch] = useState('');
  const [subCityFilter, setSubCityFilter] = useState<string>('ALL');
  const [fuelTypeFilter, setFuelTypeFilter] = useState<'ALL' | 'DIESEL' | 'BENZENE' | 'BOTH'>('ALL');

  // Hierarchy expand/collapse state
  const [expandedSubCities, setExpandedSubCities] = useState<Record<string, boolean>>({});
  const [expandedKebeles, setExpandedKebeles] = useState<Record<string, boolean>>({});

  // Submission Modal state
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Secondary Tab: Toggle between Current Requirement View and Submission History
  const [activeMainTab, setActiveMainTab] = useState<'REQUIREMENT' | 'HISTORY'>('REQUIREMENT');

  // Inspect Modal for past requests
  const [inspectReq, setInspectReq] = useState<FuelRequest | null>(null);
  const [inspectSnapshot, setInspectSnapshot] = useState<AllocationSnapshot | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Load authoritative allocation data for selected month/year
  const loadPeriodRequirement = async (month: number, year: number) => {
    setLoading(true);
    setError(null);
    try {
      const [resBuilder, resReqs] = await Promise.all([
        api.get('/fuel-requests/builder-data', { params: { month, year } }),
        api.get('/fuel-requests'),
      ]);

      if (resBuilder.data.success) {
        const d = resBuilder.data.data;
        setBuilderData(d);

        // Auto-expand all Sub-Cities and Kebeles by default
        const expSc: Record<string, boolean> = {};
        const expKb: Record<string, boolean> = {};
        d.subCities?.forEach((sc: BuilderSubCity, idx: number) => {
          expSc[sc.id] = true;
          sc.kebeles?.forEach((kb: BuilderKebele) => {
            expKb[kb.id] = true;
          });
        });
        setExpandedSubCities(expSc);
        setExpandedKebeles(expKb);
      }

      if (resReqs.data.success) {
        setRequests(resReqs.data.data);
      }
    } catch (err: any) {
      console.error('Failed to load monthly fuel requirement', err);
      setError(err.response?.data?.message || 'Failed to load monthly fuel requirement data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPeriodRequirement(selectedMonth, selectedYear);
  }, [selectedMonth, selectedYear]);

  // Check if current period already has an active submission
  const lockingRequest = useMemo(() => {
    return requests.find(
      (r) =>
        r.periodMonth === selectedMonth &&
        r.periodYear === selectedYear &&
        ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PARTIALLY_APPROVED'].includes(r.status)
    );
  }, [requests, selectedMonth, selectedYear]);

  const returnedRequest = useMemo(() => {
    return requests.find(
      (r) =>
        r.periodMonth === selectedMonth &&
        r.periodYear === selectedYear &&
        r.status === 'RETURNED'
    );
  }, [requests, selectedMonth, selectedYear]);

  // Expand / Collapse Handlers
  const toggleSubCity = (scId: string) => {
    setExpandedSubCities((prev) => ({ ...prev, [scId]: !prev[scId] }));
  };

  const toggleKebele = (kbId: string) => {
    setExpandedKebeles((prev) => ({ ...prev, [kbId]: !prev[kbId] }));
  };

  const handleExpandAll = () => {
    if (!builderData) return;
    const expSc: Record<string, boolean> = {};
    const expKb: Record<string, boolean> = {};
    builderData.subCities.forEach((sc) => {
      expSc[sc.id] = true;
      sc.kebeles.forEach((kb) => {
        expKb[kb.id] = true;
      });
    });
    setExpandedSubCities(expSc);
    setExpandedKebeles(expKb);
  };

  const handleCollapseAll = () => {
    setExpandedSubCities({});
    setExpandedKebeles({});
  };

  // Filtered Hierarchy computation preserving Sub-City -> Kebele -> Farmer tree
  const filteredSubCities = useMemo(() => {
    if (!builderData?.subCities) return [];

    const q = farmerSearch.trim().toLowerCase();

    return builderData.subCities
      .filter((sc) => {
        if (subCityFilter !== 'ALL' && sc.id !== subCityFilter && sc.name !== subCityFilter) {
          return false;
        }
        return true;
      })
      .map((sc) => {
        const filteredKebeles = sc.kebeles
          .map((kb) => {
            const filteredFarmers = kb.farmers.filter((f) => {
              // Fuel type filter
              if (fuelTypeFilter === 'DIESEL') {
                const isDiesel = f.fuelTypeName?.toLowerCase().includes('diesel') || f.pumpFuelType === 'Diesel';
                if (!isDiesel) return false;
              } else if (fuelTypeFilter === 'BENZENE') {
                const isBenzene = f.fuelTypeName?.toLowerCase().includes('benz') || f.pumpFuelType === 'Benzene';
                if (!isBenzene) return false;
              } else if (fuelTypeFilter === 'BOTH') {
                if (f.pumpFuelType !== 'Both') return false;
              }

              // Search query
              if (q) {
                const matchesName = f.fullName?.toLowerCase().includes(q);
                const matchesCode = f.farmerCode?.toLowerCase().includes(q);
                const matchesPhone = f.phone?.toLowerCase().includes(q);
                const matchesNatId = f.nationalId?.toLowerCase().includes(q);
                if (!matchesName && !matchesCode && !matchesPhone && !matchesNatId) return false;
              }

              return true;
            });

            const kbDiesel = filteredFarmers.reduce(
              (acc, f) => acc + (f.fuelTypeName?.toLowerCase().includes('benz') ? 0 : f.monthlyQuota),
              0
            );
            const kbBenzene = filteredFarmers.reduce(
              (acc, f) => acc + (f.fuelTypeName?.toLowerCase().includes('benz') ? f.monthlyQuota : 0),
              0
            );

            return {
              ...kb,
              farmers: filteredFarmers,
              displayFarmerCount: filteredFarmers.length,
              displayDieselLiters: kbDiesel,
              displayBenzeneLiters: kbBenzene,
              displayTotalLiters: kbDiesel + kbBenzene,
            };
          })
          .filter((kb) => (q || fuelTypeFilter !== 'ALL' ? kb.farmers.length > 0 : true));

        const scDiesel = filteredKebeles.reduce((acc, k) => acc + k.displayDieselLiters, 0);
        const scBenzene = filteredKebeles.reduce((acc, k) => acc + k.displayBenzeneLiters, 0);
        const scFarmers = filteredKebeles.reduce((acc, k) => acc + k.displayFarmerCount, 0);

        return {
          ...sc,
          kebeles: filteredKebeles,
          displayFarmerCount: scFarmers,
          displayDieselLiters: scDiesel,
          displayBenzeneLiters: scBenzene,
          displayTotalLiters: scDiesel + scBenzene,
        };
      })
      .filter((sc) => (q || fuelTypeFilter !== 'ALL' ? sc.displayFarmerCount > 0 : true));
  }, [builderData, farmerSearch, subCityFilter, fuelTypeFilter]);

  // Overall totals from authoritative builder summary
  const totalKebelesCount = useMemo(() => {
    if (!builderData?.subCities) return 0;
    return builderData.subCities.reduce((acc, sc) => acc + (sc.kebeles?.length || 0), 0);
  }, [builderData]);

  const currentPeriodTitle = `${formatPeriod(selectedMonth, selectedYear)} Fuel Requirement`;

  // Submit to Trade Office Handler
  const handleSubmitToTrade = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await api.post('/fuel-requests', {
        periodMonth: selectedMonth,
        periodYear: selectedYear,
        title: currentPeriodTitle,
      });

      if (res.data.success) {
        setShowSubmitModal(false);
        setSubmitSuccess(
          `Successfully submitted ${currentPeriodTitle} to Trade Office! An immutable snapshot has been recorded.`
        );
        setTimeout(() => setSubmitSuccess(null), 8000);
        await loadPeriodRequirement(selectedMonth, selectedYear);
      }
    } catch (err: any) {
      console.error('Submission failed', err);
      setSubmitError(err.response?.data?.message || 'Failed to submit fuel requirement to Trade Office');
    } finally {
      setSubmitting(false);
    }
  };

  // Inspect previous request
  const handleInspectRequest = async (req: FuelRequest) => {
    setInspectReq(req);
    setInspectSnapshot(req.snapshot || null);
    setInspectLoading(true);
    try {
      const res = await api.get(`/fuel-requests/${req.id}`);
      if (res.data.success) {
        setInspectReq(res.data.request);
        if (res.data.snapshot) setInspectSnapshot(res.data.snapshot);
      }
    } catch (err) {
      console.error('Failed to load request snapshot', err);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleExportExcel = () => {
    if (!builderData) return;

    const rows: unknown[][] = [
      ['BAHIR DAR CITY ADMINISTRATION - OFFICE OF AGRICULTURE'],
      ['MONTHLY FUEL REQUIREMENT'],
      ['Allocation Period', currentPeriodTitle],
      ['Prepared By', 'Bahir Dar Agriculture Office'],
      ['Export Date', formatEthiopianDate(new Date())],
      [],
      ['SUMMARY TOTALS'],
      ['Eligible Farmers', 'Total Requirement (L)', 'Diesel (L)', 'Benzene (L)'],
      [
        builderData.summary.totalEligibleFarmers,
        builderData.summary.totalFuelDemandLiters,
        builderData.summary.totalDieselLiters,
        builderData.summary.totalBenzeneLiters,
      ],
      [],
      ['ADMINISTRATIVE BREAKDOWN BY SUB-CITY'],
      ['Sub-City', 'Kebeles', 'Farmers', 'Diesel (L)', 'Benzene (L)', 'Total (L)'],
    ];

    builderData.subCities.forEach((sc) => {
      rows.push([sc.name, sc.kebeles.length, sc.totalFarmers, sc.dieselLiters, sc.benzeneLiters, sc.totalLiters]);
    });
    rows.push([
      'Total',
      totalKebelesCount,
      builderData.summary.totalEligibleFarmers,
      builderData.summary.totalDieselLiters,
      builderData.summary.totalBenzeneLiters,
      builderData.summary.totalFuelDemandLiters,
    ]);
    rows.push([]);
    rows.push(['DETAILED FARMER ROSTER']);
    rows.push(['Sub-City', 'Kebele', 'Farmer Name', 'Farmer Code', 'Phone', 'National ID', 'Fuel Type', 'Monthly Quota (L)', 'Assigned Station']);
    builderData.subCities.forEach((sc) => {
      sc.kebeles.forEach((kb) => {
        kb.farmers.forEach((f) => {
          rows.push([
            sc.name,
            kb.name,
            f.fullName,
            f.farmerCode,
            f.phone,
            f.nationalId || 'N/A',
            f.fuelTypeName,
            f.monthlyQuota,
            f.assignedStation?.name || 'Assigned Station',
          ]);
        });
      });
    });

    downloadExcel(
      `${currentPeriodTitle.replace(/\s+/g, '_')}_Roster.xlsx`,
      'Fuel Requirement',
      rows
    );
  };

  // Official PDF Print Export
  const handleExportPDF = () => {
    if (!builderData) return;

    const printWin = window.open('', '_blank', 'width=1100,height=850');
    if (!printWin) {
      alert('Please allow popups to generate the official print document.');
      return;
    }

    const subCityRowsHtml = builderData.subCities
      .map(
        (sc) => `
        <tr>
          <td style="padding: 7px 10px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">${sc.name}</td>
          <td style="padding: 7px 10px; border-bottom: 1px solid #e2e8f0;">${sc.kebeles.length} Kebeles</td>
          <td style="padding: 7px 10px; border-bottom: 1px solid #e2e8f0; text-align: right;">${sc.totalFarmers.toLocaleString()}</td>
          <td style="padding: 7px 10px; border-bottom: 1px solid #e2e8f0; text-align: right;">${sc.dieselLiters.toLocaleString()} L</td>
          <td style="padding: 7px 10px; border-bottom: 1px solid #e2e8f0; text-align: right;">${sc.benzeneLiters.toLocaleString()} L</td>
          <td style="padding: 7px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold;">${sc.totalLiters.toLocaleString()} L</td>
        </tr>`
      )
      .join('');

    let farmerRowsHtml = '';
    let counter = 1;
    builderData.subCities.forEach((sc) => {
      sc.kebeles.forEach((kb) => {
        kb.farmers.forEach((f) => {
          farmerRowsHtml += `
          <tr>
            <td style="padding: 5px 8px; border-bottom: 1px solid #f1f5f9; text-align: center;">${counter++}</td>
            <td style="padding: 5px 8px; border-bottom: 1px solid #f1f5f9; font-weight: 600;">${f.fullName}</td>
            <td style="padding: 5px 8px; border-bottom: 1px solid #f1f5f9; font-family: monospace;">${f.farmerCode}</td>
            <td style="padding: 5px 8px; border-bottom: 1px solid #f1f5f9;">${sc.name}</td>
            <td style="padding: 5px 8px; border-bottom: 1px solid #f1f5f9;">${kb.name}</td>
            <td style="padding: 5px 8px; border-bottom: 1px solid #f1f5f9;">${f.fuelTypeName}</td>
            <td style="padding: 5px 8px; border-bottom: 1px solid #f1f5f9; text-align: right; font-weight: bold;">${f.monthlyQuota.toLocaleString()} L</td>
            <td style="padding: 5px 8px; border-bottom: 1px solid #f1f5f9;">${f.assignedStation?.name || 'Assigned Station'}</td>
          </tr>`;
        });
      });
    });

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${currentPeriodTitle} - Official Document</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 20px; font-size: 11px; }
          .header { text-align: center; border-bottom: 2px solid #12315b; padding-bottom: 12px; margin-bottom: 16px; }
          .header h1 { font-size: 16px; margin: 0 0 4px 0; color: #12315b; text-transform: uppercase; letter-spacing: 0.5px; }
          .header h2 { font-size: 14px; margin: 0 0 4px 0; color: #0284c7; }
          .header p { margin: 2px 0; color: #64748b; font-size: 10.5px; }
          .cards { display: flex; gap: 12px; margin-bottom: 16px; }
          .card { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; background: #f8fafc; }
          .card .val { font-size: 16px; font-weight: bold; color: #12315b; }
          .card .lbl { font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 600; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 10.5px; }
          th { background: #f1f5f9; padding: 7px 10px; text-align: left; font-size: 10px; text-transform: uppercase; color: #475569; border-bottom: 1.5px solid #cbd5e1; }
          .sign-block { display: flex; justify-content: space-between; margin-top: 35px; page-break-inside: avoid; }
          .sign-col { width: 30%; text-align: center; border-top: 1px solid #475569; padding-top: 6px; font-size: 10px; color: #334155; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>የባሕር ዳር ከተማ አስተዳደር ግብርና መምሪያ</h1>
          <h2>BAHIR DAR CITY ADMINISTRATION — OFFICE OF AGRICULTURE</h2>
          <p><b>Official Monthly Fuel Allocation Requirement Document</b></p>
          <p>${currentPeriodTitle} · Generated on ${formatEthiopianDate(new Date())}</p>
        </div>

        <div class="cards">
          <div class="card">
            <div class="val">${builderData.summary.totalEligibleFarmers.toLocaleString()}</div>
            <div class="lbl">Eligible Farmers</div>
          </div>
          <div class="card">
            <div class="val">${builderData.summary.totalFuelDemandLiters.toLocaleString()} L</div>
            <div class="lbl">Total Requirement</div>
          </div>
          <div class="card">
            <div class="val">${builderData.summary.totalDieselLiters.toLocaleString()} L</div>
            <div class="lbl">Diesel Demand</div>
          </div>
          <div class="card">
            <div class="val">${builderData.summary.totalBenzeneLiters.toLocaleString()} L</div>
            <div class="lbl">Benzene Demand</div>
          </div>
        </div>

        <h3 style="font-size: 12px; margin: 12px 0 6px 0; color: #12315b; text-transform: uppercase;">1. Administrative Breakdown by Sub-City</h3>
        <table>
          <thead>
            <tr>
              <th>Sub-City</th>
              <th>Kebeles</th>
              <th style="text-align: right;">Farmers</th>
              <th style="text-align: right;">Diesel (L)</th>
              <th style="text-align: right;">Benzene (L)</th>
              <th style="text-align: right;">Total (L)</th>
            </tr>
          </thead>
          <tbody>
            ${subCityRowsHtml}
            <tr style="background: #e2e8f0; font-weight: bold;">
              <td style="padding: 7px 10px;">Total</td>
              <td style="padding: 7px 10px;">${totalKebelesCount} Kebeles</td>
              <td style="padding: 7px 10px; text-align: right;">${builderData.summary.totalEligibleFarmers.toLocaleString()}</td>
              <td style="padding: 7px 10px; text-align: right;">${builderData.summary.totalDieselLiters.toLocaleString()} L</td>
              <td style="padding: 7px 10px; text-align: right;">${builderData.summary.totalBenzeneLiters.toLocaleString()} L</td>
              <td style="padding: 7px 10px; text-align: right;">${builderData.summary.totalFuelDemandLiters.toLocaleString()} L</td>
            </tr>
          </tbody>
        </table>

        <h3 style="font-size: 12px; margin: 18px 0 6px 0; color: #12315b; text-transform: uppercase;">2. Detailed Beneficiary Farmer Roster</h3>
        <table>
          <thead>
            <tr>
              <th style="text-align: center;">#</th>
              <th>Farmer Name</th>
              <th>Farmer ID</th>
              <th>Sub-City</th>
              <th>Kebele</th>
              <th>Fuel Type</th>
              <th style="text-align: right;">Monthly Quota</th>
              <th>Assigned Station</th>
            </tr>
          </thead>
          <tbody>
            ${farmerRowsHtml}
          </tbody>
        </table>

        <div class="sign-block">
          <div class="sign-col">
            <b>Prepared By:</b><br />
            Agriculture Desk Officer<br />
            Signature & Date
          </div>
          <div class="sign-col">
            <b>Verified By:</b><br />
            Head of Agriculture Office<br />
            Official Stamp & Date
          </div>
          <div class="sign-col">
            <b>Received By:</b><br />
            Trade Office Fuel Desk<br />
            Signature & Date
          </div>
        </div>
      </body>
      </html>
    `);

    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 400);
  };

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {submitSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-2xl flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{submitSuccess}</span>
          </div>
          <button onClick={() => setSubmitSuccess(null)} className="text-emerald-600 hover:text-emerald-900">
            <X size={14} />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-2xl flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-red-600 hover:text-red-900">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main View Mode Selector */}
      <div className="flex items-center justify-between flex-wrap gap-2 pb-1">
        <div className="inline-flex rounded-xl p-1 bg-slate-200/70 border border-slate-300 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveMainTab('REQUIREMENT')}
            className={`px-3.5 py-1.5 rounded-lg transition-all ${
              activeMainTab === 'REQUIREMENT'
                ? 'bg-white text-[#12315B] shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Monthly Fuel Requirement
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('HISTORY')}
            className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              activeMainTab === 'HISTORY'
                ? 'bg-white text-[#12315B] shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History size={13} />
            <span>Submission History ({requests.length})</span>
          </button>
        </div>

        {/* Month & Year Selectors */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-gov-ink flex items-center gap-1.5">
            <Calendar size={14} className="text-gov-blue" />
            <span>Period:</span>
          </label>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-gov-blue shadow-2xs"
          >
            {ETHIOPIAN_MONTHS.map((m) => (
              <option key={m.index} value={m.index}>
                {m.en} ({m.am})
              </option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value))}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-gov-blue shadow-2xs"
          >
            {ethiopianYearChoices().map((year) => (
              <option key={year} value={year}>
                {year} ዓ.ም.
              </option>
            ))}
          </select>

          <button
            onClick={() => loadPeriodRequirement(selectedMonth, selectedYear)}
            className="p-1.5 border border-slate-300 rounded-xl bg-white text-slate-600 hover:text-gov-ink hover:bg-slate-50 transition-colors shadow-2xs"
            title="Refresh allocation"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* VIEW 1: MONTHLY FUEL REQUIREMENT PAGE (MATCHING IMAGE SPECIFICATION) */}
      {/* ===================================================================== */}
      {activeMainTab === 'REQUIREMENT' && (
        <div className="space-y-4">
          {/* Top Header Card matching image */}
          <div className="bg-[#F1F6FD] border border-[#DCE7F6] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#E8F8EE] text-[#16A34A] flex items-center justify-center shrink-0 shadow-2xs border border-[#C6F0D4]">
                <Sprout size={26} strokeWidth={2.2} />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-black text-[#12315B] tracking-tight">
                    {currentPeriodTitle}
                  </h1>
                  {lockingRequest || returnedRequest ? (
                    <StatusBadge status={(lockingRequest || returnedRequest)!.status} />
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]">
                      Auto-Generated
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#64748B] mt-0.5 font-medium">
                  Prepared by: Bahir Dar Agriculture Office • {formatEthiopianDate(new Date())}
                </p>
              </div>
            </div>

            {/* Export and Submit Actions */}
            <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-end">
              <button
                type="button"
                onClick={handleExportPDF}
                disabled={loading || !builderData}
                className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileText size={15} className="text-slate-600" />
                <span>Export PDF</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={loading || !builderData}
                className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet size={15} className="text-emerald-600" />
                <span>Export Excel</span>
              </button>

              {lockingRequest ? (
                <button
                  type="button"
                  onClick={() => handleInspectRequest(lockingRequest)}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-[#12315B] text-xs font-bold rounded-xl border border-slate-300 shadow-2xs transition-all cursor-pointer"
                >
                  <Eye size={15} />
                  <span>View Submitted Request</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(true)}
                  disabled={loading || !builderData || builderData.summary.totalEligibleFarmers === 0}
                  className="flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  <Send size={15} />
                  <span>{returnedRequest ? 'Resubmit to Trade Office' : 'Submit to Trade Office'}</span>
                </button>
              )}
            </div>
          </div>

          {!!builderData?.blockedFarmers?.length && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950">
              <p className="font-bold mb-2">
                {builderData.blockedFarmers.length} eligible farmer{builderData.blockedFarmers.length === 1 ? '' : 's'} left out of this month
              </p>
              <ul className="space-y-1">
                {builderData.blockedFarmers.slice(0, 8).map((farmer) => (
                  <li key={farmer.farmerId}>
                    <span className="font-semibold">{farmer.fullName}</span>
                    <span className="text-amber-800"> ({farmer.farmerCode}, {farmer.subCityName} / {farmer.kebeleName})</span>
                    <span> — {farmer.reason}</span>
                  </li>
                ))}
              </ul>
              {builderData.blockedFarmers.length > 8 && (
                <p className="mt-2 text-amber-800">And {builderData.blockedFarmers.length - 8} more. Fix the farmer record or the sub-city station, then refresh.</p>
              )}
            </div>
          )}

          {/* Row of 4 Summary Cards matching image */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Eligible Farmers */}
            <div className="bg-[#F4FBF7] border border-[#D1F2DF] rounded-2xl p-4 flex items-center gap-4 shadow-xs">
              <div className="w-12 h-12 rounded-full bg-[#E3F8EB] text-[#16A34A] flex items-center justify-center shrink-0">
                <Users size={22} />
              </div>
              <div>
                <div className="text-2xl font-black text-[#0F172A] tracking-tight">
                  {loading ? '—' : (builderData?.summary.totalEligibleFarmers || 0).toLocaleString()}
                </div>
                <div className="text-xs font-medium text-[#64748B]">Eligible Farmers</div>
              </div>
            </div>

            {/* 2. Total Fuel Requirement */}
            <div className="bg-[#F3F7FE] border border-[#D6E4FD] rounded-2xl p-4 flex items-center gap-4 shadow-xs">
              <div className="w-12 h-12 rounded-xl bg-[#E4EEFE] text-[#2563EB] flex items-center justify-center shrink-0">
                <Fuel size={22} />
              </div>
              <div>
                <div className="text-2xl font-black text-[#0F172A] tracking-tight">
                  {loading ? '—' : `${(builderData?.summary.totalFuelDemandLiters || 0).toLocaleString()} L`}
                </div>
                <div className="text-xs font-medium text-[#64748B]">Total Requirement</div>
              </div>
            </div>

            {/* 3. Total Diesel */}
            <div className="bg-[#FAF5FF] border border-[#E9D5FF] rounded-2xl p-4 flex items-center gap-4 shadow-xs">
              <div className="w-12 h-12 rounded-xl bg-[#F3E8FF] text-[#9333EA] flex items-center justify-center shrink-0">
                <Fuel size={22} />
              </div>
              <div>
                <div className="text-2xl font-black text-[#0F172A] tracking-tight">
                  {loading ? '—' : `${(builderData?.summary.totalDieselLiters || 0).toLocaleString()} L`}
                </div>
                <div className="text-xs font-medium text-[#64748B]">Diesel</div>
              </div>
            </div>

            {/* 4. Total Benzene */}
            <div className="bg-[#FFF9F2] border border-[#FED7AA] rounded-2xl p-4 flex items-center gap-4 shadow-xs">
              <div className="w-12 h-12 rounded-xl bg-[#FFEDD5] text-[#EA580C] flex items-center justify-center shrink-0">
                <Fuel size={22} />
              </div>
              <div>
                <div className="text-2xl font-black text-[#0F172A] tracking-tight">
                  {loading ? '—' : `${(builderData?.summary.totalBenzeneLiters || 0).toLocaleString()} L`}
                </div>
                <div className="text-xs font-medium text-[#64748B]">Benzene</div>
              </div>
            </div>
          </div>

          {/* Row of Administrative Breakdown Table matching image */}
          <div className="bg-white border border-[#DCE7F6] rounded-2xl p-5 shadow-xs space-y-3.5">
            <h2 className="text-sm font-bold text-[#12315B] flex items-center gap-2">
              <Activity size={18} className="text-[#2563EB]" />
              <span>Administrative Breakdown</span>
            </h2>

            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] text-[#475569] font-bold border-b border-slate-200">
                    <th className="p-3">Sub-City</th>
                    <th className="p-3">Kebeles</th>
                    <th className="p-3 text-right">Farmers</th>
                    <th className="p-3 text-right">Diesel (L)</th>
                    <th className="p-3 text-right">Benzene (L)</th>
                    <th className="p-3 text-right">Total (L)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        Loading administrative breakdown...
                      </td>
                    </tr>
                  ) : builderData?.subCities && builderData.subCities.length > 0 ? (
                    builderData.subCities.map((sc) => (
                      <tr key={sc.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-3 font-semibold text-slate-800">
                          {sc.name} {sc.nameAmharic ? `(${sc.nameAmharic})` : ''}
                        </td>
                        <td className="p-3 text-slate-600">{sc.kebeles.length} Kebeles</td>
                        <td className="p-3 text-right font-medium text-slate-700">
                          {sc.totalFarmers.toLocaleString()}
                        </td>
                        <td className="p-3 text-right font-mono text-purple-700">
                          {sc.dieselLiters.toLocaleString()}
                        </td>
                        <td className="p-3 text-right font-mono text-amber-700">
                          {sc.benzeneLiters.toLocaleString()}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-[#12315B]">
                          {sc.totalLiters.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        No administrative data found for this period.
                      </td>
                    </tr>
                  )}
                  {/* Total Row */}
                  {!loading && builderData && (
                    <tr className="bg-[#EEF4FF] text-[#12315B] font-bold border-t-2 border-[#BFDBFE]">
                      <td className="p-3">Total</td>
                      <td className="p-3">{totalKebelesCount} Kebeles</td>
                      <td className="p-3 text-right">
                        {builderData.summary.totalEligibleFarmers.toLocaleString()}
                      </td>
                      <td className="p-3 text-right">
                        {builderData.summary.totalDieselLiters.toLocaleString()}
                      </td>
                      <td className="p-3 text-right">
                        {builderData.summary.totalBenzeneLiters.toLocaleString()}
                      </td>
                      <td className="p-3 text-right font-black">
                        {builderData.summary.totalFuelDemandLiters.toLocaleString()}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Row of Detailed Farmer List matching image */}
          <div className="bg-white border border-[#DCE7F6] rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#12315B] flex items-center gap-2">
                <Users size={18} className="text-[#2563EB]" />
                <span>Detailed Farmer List</span>
              </h2>

              {/* Filters matching image */}
              <div className="flex items-center gap-2.5 flex-wrap w-full md:w-auto">
                <div className="relative flex-1 md:w-64">
                  <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={farmerSearch}
                    onChange={(e) => setFarmerSearch(e.target.value)}
                    placeholder="Search by farmer name or code..."
                    className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-gov-blue bg-white"
                  />
                  {farmerSearch && (
                    <button
                      onClick={() => setFarmerSearch('')}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                <select
                  value={subCityFilter}
                  onChange={(e) => setSubCityFilter(e.target.value)}
                  className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-gov-blue"
                >
                  <option value="ALL">All Sub-Cities</option>
                  {builderData?.subCities.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>

                <select
                  value={fuelTypeFilter}
                  onChange={(e) => setFuelTypeFilter(e.target.value as any)}
                  className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-gov-blue"
                >
                  <option value="ALL">All Fuel Types</option>
                  <option value="DIESEL">Diesel Only</option>
                  <option value="BENZENE">Benzene Only</option>
                  <option value="BOTH">Dual Fuel (Both)</option>
                </select>

                <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
                  <button
                    type="button"
                    onClick={handleExpandAll}
                    className="text-[11px] font-semibold text-gov-blue hover:underline"
                  >
                    Expand All
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={handleCollapseAll}
                    className="text-[11px] font-semibold text-slate-500 hover:underline"
                  >
                    Collapse
                  </button>
                </div>
              </div>
            </div>

            {/* Hierarchical Tree Structure: Sub-City -> Kebele -> Farmer Table */}
            <div className="space-y-3">
              {loading ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  Loading authoritative farmer hierarchy...
                </div>
              ) : filteredSubCities.length > 0 ? (
                filteredSubCities.map((sc) => {
                  const isScExpanded = expandedSubCities[sc.id] ?? true;

                  return (
                    <div key={sc.id} className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                      {/* LEVEL 1: Sub-City Group Row */}
                      <div
                        onClick={() => toggleSubCity(sc.id)}
                        className="bg-[#EEF4FF] hover:bg-[#E2EDFE] px-4 py-2.5 flex items-center justify-between text-xs font-bold text-[#12315B] cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          {isScExpanded ? (
                            <ChevronDown size={16} className="text-[#2563EB]" />
                          ) : (
                            <ChevronRight size={16} className="text-[#2563EB]" />
                          )}
                          <span>
                            {sc.name} ({sc.displayFarmerCount} Farmers • {sc.displayDieselLiters.toLocaleString()} L Diesel • {sc.displayBenzeneLiters.toLocaleString()} L Benzene)
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-semibold">
                          {isScExpanded ? 'Click to collapse' : 'Click to expand'}
                        </span>
                      </div>

                      {/* LEVEL 2 & 3: Kebeles and Farmers inside Sub-City */}
                      {isScExpanded && (
                        <div className="p-3 sm:p-4 space-y-3 bg-white">
                          {sc.kebeles.map((kb) => {
                            const isKbExpanded = expandedKebeles[kb.id] ?? true;

                            return (
                              <div
                                key={kb.id}
                                className="border border-slate-200/80 rounded-xl overflow-hidden"
                              >
                                {/* LEVEL 2: Kebele Group Row */}
                                <div
                                  onClick={() => toggleKebele(kb.id)}
                                  className="bg-[#F8FAFC] hover:bg-[#F1F5F9] px-3.5 py-2 flex items-center justify-between text-xs font-semibold text-[#1E293B] cursor-pointer transition-colors"
                                >
                                  <div className="flex items-center gap-2">
                                    {isKbExpanded ? (
                                      <ChevronDown size={14} className="text-slate-500" />
                                    ) : (
                                      <ChevronRight size={14} className="text-slate-500" />
                                    )}
                                    <span>
                                      {kb.name} ({kb.displayFarmerCount} Farmers • {kb.displayDieselLiters.toLocaleString()} L Diesel • {kb.displayBenzeneLiters.toLocaleString()} L Benzene)
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-slate-400">
                                    {kb.farmers.length} lines
                                  </span>
                                </div>

                                {/* LEVEL 3: Farmers Table */}
                                {isKbExpanded && (
                                  <div className="overflow-x-auto bg-white">
                                    <table className="w-full text-left text-xs">
                                      <thead>
                                        <tr className="border-y border-slate-100 bg-slate-50/50 text-[10.5px] font-semibold text-slate-500">
                                          <th className="p-2.5 text-center w-12">#</th>
                                          <th className="p-2.5">Farmer Name</th>
                                          <th className="p-2.5">Farmer ID</th>
                                          <th className="p-2.5">Fuel Type</th>
                                          <th className="p-2.5 text-right">Monthly Quota</th>
                                          <th className="p-2.5">Assigned Station</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {kb.farmers.map((farmer, fIdx) => {
                                          const isBenzene = farmer.fuelTypeName?.toLowerCase().includes('benz');
                                          const isBoth = farmer.pumpFuelType === 'Both';

                                          return (
                                            <tr key={farmer.id} className="hover:bg-slate-50/80 transition-colors">
                                              <td className="p-2.5 text-center text-slate-400 font-mono text-[11px]">
                                                {fIdx + 1}
                                              </td>
                                              <td className="p-2.5 font-bold text-slate-800">
                                                {farmer.fullName}
                                              </td>
                                              <td className="p-2.5 font-mono text-[11px] text-gov-blue font-semibold">
                                                {farmer.farmerCode}
                                              </td>
                                              <td className="p-2.5">
                                                {isBoth ? (
                                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-200">
                                                    ሁለቱም (Both)
                                                  </span>
                                                ) : isBenzene ? (
                                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                                    ቤንዚል (Benzene)
                                                  </span>
                                                ) : (
                                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                                    ናፍጣ (Diesel)
                                                  </span>
                                                )}
                                              </td>
                                              <td className="p-2.5 text-right font-mono font-bold text-slate-800">
                                                {farmer.monthlyQuota.toLocaleString()} L
                                              </td>
                                              <td className="p-2.5 text-slate-600">
                                                <div className="flex items-center gap-1">
                                                  <MapPin size={12} className="text-gov-blue shrink-0" />
                                                  <span>{farmer.assignedStation?.name || 'Municipal Station'}</span>
                                                </div>
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="py-10 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">
                  No farmers match the specified search or filter criteria.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: SUBMISSIONS HISTORY & STATUS MONITORING */}
      {/* ===================================================================== */}
      {activeMainTab === 'HISTORY' && (
        <div className="bg-white border border-[#DCE7F6] rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#12315B] flex items-center gap-2">
                <History size={18} className="text-[#2563EB]" />
                <span>Monthly Allocation Submissions History</span>
              </h2>
              <p className="text-xs text-slate-500">
                Audit trail of all monthly fuel requirement packages submitted to Trade Office
              </p>
            </div>
            <button
              onClick={() => loadPeriodRequirement(selectedMonth, selectedYear)}
              className="text-xs font-semibold text-gov-blue hover:underline flex items-center gap-1"
            >
              <RefreshCw size={12} />
              <span>Refresh History</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] text-[#475569] font-bold border-b border-slate-200">
                  <th className="p-3">Allocation Title</th>
                  <th className="p-3">Period</th>
                  <th className="p-3">Beneficiaries</th>
                  <th className="p-3 text-right">Volume</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Submitted At</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3">
                      <div className="font-bold text-[#12315B]">{req.title}</div>
                      <div className="text-[10px] font-mono text-slate-400">{req.requestNumber}</div>
                    </td>
                    <td className="p-3 font-semibold text-slate-700">
                      {formatPeriod(req.periodMonth, req.periodYear)}
                    </td>
                    <td className="p-3">{req.totalFarmersCount} Farmers</td>
                    <td className="p-3 text-right font-mono font-bold text-slate-800">
                      {Number(req.totalLitersRequested).toLocaleString()} L
                    </td>
                    <td className="p-3">
                      <StatusBadge status={req.status} />
                    </td>
                    <td className="p-3 text-slate-500 text-[11px]">
                      {formatEthiopianDate(req.submittedAt || (req as any).createdAt || Date.now())}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleInspectRequest(req)}
                        className="px-3 py-1 bg-gov-softBlue text-gov-blue hover:bg-[#d5e4fc] rounded-lg font-bold text-xs transition-colors cursor-pointer"
                      >
                        Inspect Dossier
                      </button>
                    </td>
                  </tr>
                ))}
                {requests.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No fuel allocations submitted yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBMISSION CONFIRMATION MODAL */}
      {/* ===================================================================== */}
      {showSubmitModal && builderData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-gray-200 overflow-hidden animate-in fade-in duration-150">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-slate-50/80">
              <h3 className="text-base font-bold text-gov-ink flex items-center gap-2">
                <Send size={18} className="text-[#2563EB]" />
                <span>Confirm Monthly Fuel Requirement Submission</span>
              </h3>
              <button
                onClick={() => setShowSubmitModal(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {submitError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-2 font-medium">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <p className="text-slate-600 leading-relaxed">
                You are about to submit the authoritative monthly fuel requirement for <b>{currentPeriodTitle}</b> to the Trade Office.
              </p>

              <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2">
                <div className="flex justify-between items-center text-slate-700">
                  <span className="font-semibold">Allocation Title:</span>
                  <span className="font-bold text-[#12315B]">{currentPeriodTitle}</span>
                </div>
                <div className="flex justify-between items-center text-slate-700">
                  <span className="font-semibold">Eligible Beneficiaries:</span>
                  <span className="font-mono font-bold">{builderData.summary.totalEligibleFarmers} Farmers</span>
                </div>
                <div className="flex justify-between items-center text-slate-700">
                  <span className="font-semibold">Diesel Requirement:</span>
                  <span className="font-mono font-bold text-purple-700">
                    {builderData.summary.totalDieselLiters.toLocaleString()} Liters
                  </span>
                </div>
                <div className="flex justify-between items-center text-slate-700">
                  <span className="font-semibold">Benzene Requirement:</span>
                  <span className="font-mono font-bold text-amber-700">
                    {builderData.summary.totalBenzeneLiters.toLocaleString()} Liters
                  </span>
                </div>
                <div className="border-t border-blue-200 pt-1.5 flex justify-between items-center font-bold text-slate-900">
                  <span>Grand Total Fuel Demand:</span>
                  <span className="font-mono text-sm text-[#2563EB]">
                    {builderData.summary.totalFuelDemandLiters.toLocaleString()} Liters
                  </span>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 leading-relaxed">
                • An immutable snapshot of this requirement will be permanently archived for Trade Office review.
                <br />
                • Farmers without a recorded fuel amount, or whose sub-city has no station, are not included.
                <br />
                • {returnedRequest ? 'Trade returned this month. Resubmitting replaces that request with the current list.' : `Once submitted, ${formatPeriod(selectedMonth, selectedYear)} stays with Trade until it is returned or rejected.`}
              </div>
            </div>

            <div className="p-4 border-t border-gray-100 flex items-center justify-end gap-2 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitToTrade}
                disabled={submitting}
                className="px-5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Submitting to Trade...</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>Confirm and Submit</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* REQUEST INSPECTION MODAL */}
      {/* ===================================================================== */}
      {inspectReq && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-gray-200 max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in">
            <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-gov-ink flex items-center gap-2">
                  <Eye size={18} className="text-gov-blue" />
                  <span>{inspectReq.title}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  {inspectReq.requestNumber} · Submitted by {inspectReq.submittedBy?.fullName} on{' '}
                  {formatEthiopianDate(inspectReq.submittedAt || (inspectReq as any).createdAt || Date.now())}
                </p>
              </div>
              <button
                onClick={() => setInspectReq(null)}
                className="text-gray-400 hover:text-gray-700 p-1.5"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 flex-1 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[10px]">Beneficiaries</span>
                  <b className="text-base text-slate-800">{inspectReq.totalFarmersCount} Farmers</b>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[10px]">Requested Quota</span>
                  <b className="text-base text-gov-blue">
                    {Number(inspectReq.totalLitersRequested).toLocaleString()} L
                  </b>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[10px]">Status</span>
                  <div className="mt-1">
                    <StatusBadge status={inspectReq.status} />
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[10px]">Period</span>
                  <b className="text-base text-slate-800">
                    {formatPeriod(inspectReq.periodMonth, inspectReq.periodYear)}
                  </b>
                </div>
              </div>

              {inspectSnapshot?.administrativeBreakdown && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-2.5 bg-slate-50 font-bold border-b border-slate-200 text-slate-700">
                    Archived Administrative Snapshot
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50/50 text-slate-500 font-semibold border-b border-slate-200">
                        <th className="p-2.5">Sub-City</th>
                        <th className="p-2.5 text-right">Farmers</th>
                        <th className="p-2.5 text-right">Diesel</th>
                        <th className="p-2.5 text-right">Benzene</th>
                        <th className="p-2.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {inspectSnapshot.administrativeBreakdown.map((row) => (
                        <tr key={row.subCityId}>
                          <td className="p-2.5 font-semibold text-slate-800">{row.subCityName}</td>
                          <td className="p-2.5 text-right font-mono">{row.farmerCount}</td>
                          <td className="p-2.5 text-right font-mono">{row.dieselLiters.toLocaleString()} L</td>
                          <td className="p-2.5 text-right font-mono">{row.benzeneLiters.toLocaleString()} L</td>
                          <td className="p-2.5 text-right font-mono font-bold text-gov-blue">
                            {row.totalLiters.toLocaleString()} L
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-gray-100 flex justify-end bg-slate-50">
              <button
                type="button"
                onClick={() => setInspectReq(null)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl font-semibold text-xs transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RequestsPage;
