import React, { useEffect, useState } from 'react';
import api, { getAssetUrl } from '../../services/api';
import { Farmer, Kebele, SubCity } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FarmerDigitalIdCard } from '../../components/cards/FarmerDigitalIdCard';
import { A4BatchCardSheet } from '../../components/cards/A4BatchCardSheet';
import { printFarmerCardDocument, printBatchCardsDocument } from '../../utils/print';
import {
  QrCode,
  Printer,
  Search,
  RefreshCw,
  X,
  User,
  CheckSquare,
  Square,
  Layers,
  FileText,
  Camera,
  Upload,
} from 'lucide-react';
import QRCode from 'qrcode';

export const FarmerCardsPage: React.FC = () => {
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [subCities, setSubCities] = useState<SubCity[]>([]);
  const [kebeles, setKebeles] = useState<Kebele[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [subCityFilter, setSubCityFilter] = useState('');
  const [kebeleFilter, setKebeleFilter] = useState('');

  // Selected farmers for batch printing
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Single Card Modal
  const [selectedFarmer, setSelectedFarmer] = useState<Farmer | null>(null);
  const [cardQrDataUrl, setCardQrDataUrl] = useState<string>('');
  const [cardSide, setCardSide] = useState<'front' | 'back' | 'both'>('front');
  const [uploadingPhotoForId, setUploadingPhotoForId] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // A4 Batch Print Modal
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchSide, setBatchSide] = useState<'front' | 'back' | 'both'>('both');
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const loadMeta = async () => {
      try {
        const [scRes, kbRes] = await Promise.all([
          api.get('/meta/sub-cities'),
          api.get('/meta/kebeles'),
        ]);
        if (scRes.data.success) setSubCities(scRes.data.subCities);
        if (kbRes.data.success) setKebeles(kbRes.data.kebeles);
      } catch (err) {
        console.warn('Failed to load sub-cities/kebeles', err);
      }
    };
    loadMeta();
  }, []);

  const fetchFarmers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/farmers', {
        params: {
          search: search || undefined,
          subCityId: subCityFilter || undefined,
          kebeleId: kebeleFilter || undefined,
          limit: 200,
        },
      });
      if (res.data.success) {
        setFarmers(res.data.data);
        return res.data.data as Farmer[];
      }
    } catch (err) {
      console.error('Failed to load farmer cards', err);
    } finally {
      setLoading(false);
    }
    return [];
  };

  useEffect(() => {
    fetchFarmers();
  }, [search, subCityFilter, kebeleFilter]);

  const handleUploadFarmerPhoto = async (
    farmerId: string,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowed.includes(file.type)) {
      setPhotoError('Invalid photo format. Only JPG and PNG are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Photo exceeds 5MB limit.');
      return;
    }

    setUploadingPhotoForId(farmerId);
    setPhotoError(null);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await api.post(`/farmers/${farmerId}/photo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data.success) {
        const updatedPhotoUrl = res.data.photoUrl || res.data.farmer?.photoUrl;
        if (updatedPhotoUrl) {
          setFarmers((prev) =>
            prev.map((f) => (f.id === farmerId ? { ...f, photoUrl: updatedPhotoUrl } : f)),
          );
          setSelectedFarmer((prev) =>
            prev && prev.id === farmerId ? { ...prev, photoUrl: updatedPhotoUrl } : prev,
          );
        }
        await fetchFarmers();
      }
    } catch (err: any) {
      setPhotoError(err.response?.data?.message || 'Failed to upload farmer photo.');
    } finally {
      setUploadingPhotoForId(null);
    }
  };

  // Pre-generate QR codes when opening batch modal or single card
  const handleOpenCard = async (farmer: Farmer) => {
    setSelectedFarmer(farmer);
    const activeCard = farmer.cards?.find((c) => c.status === 'ACTIVE') || farmer.cards?.[0];
    const token = activeCard ? activeCard.qrToken : farmer.farmerCode;
    const url = await QRCode.toDataURL(token, { width: 180, margin: 1 });
    setCardQrDataUrl(url);
  };

  const handleOpenBatchModal = async () => {
    const targetFarmers = selectedIds.length > 0
      ? farmers.filter((f) => selectedIds.includes(f.id))
      : farmers;

    const map: Record<string, string> = {};
    for (const f of targetFarmers) {
      const activeCard = f.cards?.find((c) => c.status === 'ACTIVE') || f.cards?.[0];
      const token = activeCard ? activeCard.qrToken : f.farmerCode;
      map[f.id] = await QRCode.toDataURL(token, { width: 150, margin: 1 });
    }
    setQrMap(map);
    setShowBatchModal(true);
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.length === farmers.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(farmers.map((f) => f.id));
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handlePrintSingle = async () => {
    if (!selectedFarmer) return;
    try {
      await api.post(`/farmers/${selectedFarmer.id}/cards/log-print`, {
        printType: cardSide === 'both' ? 'SINGLE_BOTH' : cardSide === 'front' ? 'SINGLE_FRONT' : 'SINGLE_BACK',
      });
    } catch (err) {
      console.warn('Print log failed', err);
    }
    printFarmerCardDocument(selectedFarmer, cardSide);
  };

  const handlePrintBatch = async () => {
    const targetFarmers = selectedIds.length > 0
      ? farmers.filter((f) => selectedIds.includes(f.id))
      : farmers;

    for (const f of targetFarmers) {
      api.post(`/farmers/${f.id}/cards/log-print`, { printType: 'BATCH_A4' }).catch(() => null);
    }
    printBatchCardsDocument(targetFarmers.length, batchSide);
  };

  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const handleReissueCard = async (farmerId: string) => {
    setUpdatingId(farmerId);
    setPhotoError(null);
    try {
      await api.post(`/farmers/${farmerId}/cards/issue`, { reason: 'Official replacement card' });
      const fresh = await fetchFarmers();
      if (selectedFarmer && selectedFarmer.id === farmerId) {
        const updated = fresh.find((f) => f.id === farmerId);
        if (updated) await handleOpenCard(updated);
      }
    } catch (err: any) {
      setPhotoError(err.response?.data?.message || 'Failed to re-issue card');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateCardStatus = async (
    farmerId: string,
    status: 'ACTIVE' | 'LOST' | 'DEACTIVATED',
    cardId?: string,
  ) => {
    setUpdatingId(farmerId);
    setPhotoError(null);
    try {
      await api.patch(`/farmers/${farmerId}/cards/status`, { status, cardId });
      const fresh = await fetchFarmers();
      if (selectedFarmer && selectedFarmer.id === farmerId) {
        const updated = fresh.find((f) => f.id === farmerId);
        if (updated) await handleOpenCard(updated);
      }
    } catch (err: any) {
      setPhotoError(err.response?.data?.message || 'Failed to update card status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateEligibility = async (
    farmerId: string,
    eligibilityStatus: 'ELIGIBLE' | 'UNDER_REVIEW' | 'SUSPENDED' | 'INELIGIBLE',
  ) => {
    setUpdatingId(farmerId);
    setPhotoError(null);
    try {
      await api.put(`/farmers/${farmerId}`, {
        eligibilityStatus,
        isActive: eligibilityStatus === 'ELIGIBLE' || eligibilityStatus === 'UNDER_REVIEW',
      });
      const fresh = await fetchFarmers();
      if (selectedFarmer && selectedFarmer.id === farmerId) {
        const updated = fresh.find((f) => f.id === farmerId);
        if (updated) await handleOpenCard(updated);
      }
    } catch (err: any) {
      setPhotoError(err.response?.data?.message || 'Failed to update farmer eligibility');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gov-ink mb-1">
            Farmer Cards &amp; QR Identity
          </h1>
          <p className="text-xs text-gov-muted">
            Official government-style wallet-size ID cards with passport photos and secure verification tokens issued by Bahir Dar City Farmers Digital Fuel Coupon System
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleOpenBatchModal}
            className="border border-gov-line bg-white hover:bg-gray-50 text-gov-ink text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
          >
            <Layers size={14} className="text-gov-muted" />
            <span>
              A4 Batch Print {selectedIds.length > 0 ? `(${selectedIds.length})` : '(Sheet)'}
            </span>
          </button>
        </div>
      </div>

      {/* Search & Sub-City / Kebele Filters Bar */}
      <div className="bg-white border border-gov-line rounded-[13px] p-3 shadow-2xs flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Farmer ID, Name, or Card Serial..."
            className="w-full pl-9 pr-3 py-2 border border-gov-line rounded-lg text-xs text-gov-ink focus:outline-none focus:border-gov-blue bg-white"
          />
          <Search size={15} className="absolute left-3 top-2.5 text-gov-muted" />
        </div>

        <select
          aria-label="Filter by Sub-City"
          value={subCityFilter}
          onChange={(e) => {
            setSubCityFilter(e.target.value);
            setKebeleFilter('');
            setSelectedIds([]);
          }}
          className="border border-gov-line rounded-lg px-2.5 py-2 text-xs text-gov-ink bg-white focus:outline-none focus:border-gov-blue"
        >
          <option value="">All Sub-Cities</option>
          {subCities.map((sc) => (
            <option key={sc.id} value={sc.id}>
              {sc.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Kebele"
          value={kebeleFilter}
          onChange={(e) => {
            setKebeleFilter(e.target.value);
            setSelectedIds([]);
          }}
          className="border border-gov-line rounded-lg px-2.5 py-2 text-xs text-gov-ink bg-white focus:outline-none focus:border-gov-blue"
        >
          <option value="">All Kebeles</option>
          {(subCityFilter
            ? kebeles.filter((k) => k.subCityId === subCityFilter)
            : kebeles
          ).map((kb) => (
            <option key={kb.id} value={kb.id}>
              {kb.name}
            </option>
          ))}
        </select>

        <button
          onClick={handleToggleSelectAll}
          className="px-3 py-2 border border-gov-line rounded-lg hover:bg-gray-50 text-xs font-semibold text-gov-ink flex items-center gap-1.5"
        >
          {selectedIds.length === farmers.length && farmers.length > 0 ? (
            <CheckSquare size={14} className="text-gov-blue" />
          ) : (
            <Square size={14} className="text-gray-400" />
          )}
          <span>{selectedIds.length === farmers.length && farmers.length > 0 ? 'Deselect All' : 'Select All'}</span>
        </button>

        <button
          onClick={fetchFarmers}
          className="p-2 border border-gov-line rounded-lg hover:bg-gray-50 text-gov-muted"
        >
          <RefreshCw size={14} />
        </button>
      </div>

      {photoError && (
        <div role="alert" className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          <span>{photoError}</span>
          <button type="button" onClick={() => setPhotoError(null)} className="text-red-500 hover:text-red-700">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Cards Table */}
      <div className="bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gov-line bg-gray-50/50">
                <th className="p-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === farmers.length && farmers.length > 0}
                    onChange={handleToggleSelectAll}
                    className="rounded border-gray-300 text-gov-blue focus:ring-0"
                  />
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  Farmer ID
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  Beneficiary Farmer &amp; Photo
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  Card Serial Number
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  Card Status
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  Eligibility
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {farmers.map((farmer) => {
                const card = farmer.cards?.find((c) => c.status === 'ACTIVE') || farmer.cards?.[0];
                const isSelected = selectedIds.includes(farmer.id);
                return (
                  <tr key={farmer.id} className={`hover:bg-gray-50/60 transition-colors ${isSelected ? 'bg-blue-50/30' : ''}`}>
                    <td className="p-3 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelect(farmer.id)}
                        className="rounded border-gray-300 text-gov-blue focus:ring-0"
                      />
                    </td>
                    <td className="p-3 font-semibold text-gov-blue font-mono">{farmer.farmerCode}</td>
                    <td className="p-3 font-medium text-gov-ink">
                      <div className="flex items-center gap-2.5">
                        <label
                          className="relative w-8 h-8 rounded-full bg-slate-100 border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer group hover:border-gov-blue"
                          title={farmer.photoUrl ? 'Click to replace photo' : 'Click to upload photo'}
                        >
                          {farmer.photoUrl ? (
                            <img
                              src={getAssetUrl(farmer.photoUrl)}
                              alt={farmer.fullName}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <User size={15} className="text-gray-400" />
                          )}
                          <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <Camera size={12} />
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png"
                            className="hidden"
                            disabled={uploadingPhotoForId === farmer.id}
                            onChange={(e) => handleUploadFarmerPhoto(farmer.id, e)}
                          />
                        </label>
                        <div>
                          <div className="font-semibold text-gray-900">{farmer.fullName}</div>
                          {uploadingPhotoForId === farmer.id ? (
                            <span className="text-[9px] text-gov-blue font-semibold">
                              Uploading photo...
                            </span>
                          ) : !farmer.photoUrl ? (
                            <label className="inline-flex items-center gap-1 text-[9px] text-amber-800 font-semibold bg-amber-50 hover:bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300 cursor-pointer transition-colors">
                              <Upload size={9} />
                              <span>Photo Missing · Upload</span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png"
                                className="hidden"
                                onChange={(e) => handleUploadFarmerPhoto(farmer.id, e)}
                              />
                            </label>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="p-3 font-mono text-[11px] text-gov-muted">
                      {card?.cardSerialNumber || 'NO_CARD_ISSUED'}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          status={card?.status || 'PENDING'}
                          label={card?.status === 'ACTIVE' ? 'Card Active' : undefined}
                        />
                        {card ? (
                          <select
                            aria-label={`Change card status for ${farmer.fullName}`}
                            value={card.status}
                            disabled={updatingId === farmer.id}
                            onChange={(e) =>
                              handleUpdateCardStatus(
                                farmer.id,
                                e.target.value as 'ACTIVE' | 'LOST' | 'DEACTIVATED',
                                card.id,
                              )
                            }
                            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 focus:border-gov-blue focus:outline-none disabled:opacity-50"
                          >
                            <option value="ACTIVE">Active</option>
                            <option value="LOST">Mark Lost</option>
                            <option value="DEACTIVATED">Deactivate</option>
                          </select>
                        ) : (
                          <button
                            type="button"
                            disabled={updatingId === farmer.id || farmer.eligibilityStatus !== 'ELIGIBLE'}
                            onClick={() => handleReissueCard(farmer.id)}
                            className="rounded border border-gov-blue/30 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-gov-blue hover:bg-blue-100 disabled:opacity-50"
                          >
                            Issue Card
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <select
                        aria-label={`Change eligibility for ${farmer.fullName}`}
                        value={farmer.eligibilityStatus}
                        disabled={updatingId === farmer.id}
                        onChange={(e) =>
                          handleUpdateEligibility(
                            farmer.id,
                            e.target.value as 'ELIGIBLE' | 'UNDER_REVIEW' | 'SUSPENDED' | 'INELIGIBLE',
                          )
                        }
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide focus:outline-none disabled:opacity-50 ${
                          farmer.eligibilityStatus === 'ELIGIBLE'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : farmer.eligibilityStatus === 'UNDER_REVIEW'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        <option value="ELIGIBLE">ELIGIBLE</option>
                        <option value="UNDER_REVIEW">UNDER REVIEW</option>
                        <option value="SUSPENDED">SUSPENDED</option>
                        <option value="INELIGIBLE">INELIGIBLE</option>
                      </select>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleOpenCard(farmer)}
                        className="inline-flex items-center gap-1 bg-gov-softBlue text-gov-blue hover:bg-[#d6e4ff] px-2.5 py-1.5 rounded-lg font-semibold text-xs transition-colors"
                      >
                        <QrCode size={13} />
                        <span>View Card</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
              {farmers.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gov-muted text-xs">
                    No farmer cards found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* =========================================================================
          PRINTABLE OFFICIAL SINGLE CARD MODAL
          ========================================================================= */}
      {selectedFarmer && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-gov-line shadow-2xl overflow-hidden my-6">
            <div className="p-4 border-b border-gov-line flex justify-between items-center bg-gray-50/50">
              <div>
                <h3 className="text-sm font-bold text-gov-ink m-0">Official Wallet-Size Farmer Digital ID Card</h3>
                <p className="text-[11px] text-gov-muted m-0">
                  Standard CR80 ID-1 Physical Dimensions: 85.60 mm × 53.98 mm
                </p>
              </div>
              <button
                onClick={() => setSelectedFarmer(null)}
                className="text-gov-muted hover:text-gov-ink p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Side Controls */}
            <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-slate-50 text-xs">
              <span className="font-semibold text-gray-700">Display Side:</span>
              <div className="inline-flex rounded-lg border border-gray-300 p-0.5 bg-white">
                <button
                  type="button"
                  onClick={() => setCardSide('front')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                    cardSide === 'front' ? 'bg-[#12315B] text-white' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Front
                </button>
                <button
                  type="button"
                  onClick={() => setCardSide('back')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                    cardSide === 'back' ? 'bg-[#12315B] text-white' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setCardSide('both')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                    cardSide === 'both' ? 'bg-[#12315B] text-white' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Both Sides
                </button>
              </div>
            </div>

            {/* Official Card Target for Browser Printing & E2E Tests */}
            <div className="p-6 bg-slate-100 flex items-center justify-center min-h-[220px]">
              <div id="printable-card" className="p-2">
                <FarmerDigitalIdCard
                  farmer={selectedFarmer}
                  qrDataUrl={cardQrDataUrl}
                  side={cardSide}
                  mode="preview"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-gov-line bg-gray-50/50 flex flex-col sm:flex-row justify-between items-center gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleReissueCard(selectedFarmer.id)}
                  disabled={updatingId === selectedFarmer.id}
                  className="text-xs text-gov-blue hover:underline font-semibold disabled:opacity-50"
                >
                  Official Re-issue Card ↻
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateCardStatus(selectedFarmer.id, 'LOST')}
                  disabled={updatingId === selectedFarmer.id}
                  className="text-xs text-amber-700 hover:bg-amber-50 border border-amber-200 bg-white px-2.5 py-1 rounded-md font-semibold disabled:opacity-50"
                >
                  Mark Lost
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateCardStatus(selectedFarmer.id, 'DEACTIVATED')}
                  disabled={updatingId === selectedFarmer.id}
                  className="text-xs text-red-700 hover:bg-red-50 border border-red-200 bg-white px-2.5 py-1 rounded-md font-semibold disabled:opacity-50"
                >
                  Deactivate
                </button>
                <label className="inline-flex items-center gap-1 text-xs text-slate-700 hover:text-gov-blue font-semibold cursor-pointer border border-slate-200 bg-white px-2.5 py-1 rounded-md">
                  <Camera size={12} />
                  <span>
                    {uploadingPhotoForId === selectedFarmer.id
                      ? 'Uploading...'
                      : selectedFarmer.photoUrl
                      ? 'Replace Photo'
                      : 'Upload Photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    className="hidden"
                    disabled={uploadingPhotoForId === selectedFarmer.id}
                    onChange={(e) => handleUploadFarmerPhoto(selectedFarmer.id, e)}
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedFarmer(null)}
                  className="px-4 py-2 border border-gov-line bg-white rounded-lg text-xs font-semibold text-gov-ink hover:bg-gray-100"
                >
                  Close
                </button>
                <button
                  onClick={handlePrintSingle}
                  className="px-4 py-2 bg-[#12315B] hover:bg-[#0d2444] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs"
                >
                  <Printer size={14} />
                  <span>Print Physical Card</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          A4 BATCH SHEET PRINT MODAL
          ========================================================================= */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-5xl w-full border border-gov-line shadow-2xl overflow-hidden my-4 sm:my-6">
            <div className="p-4 border-b border-gov-line flex justify-between items-center bg-gray-50/50">
              <div>
                <h3 className="text-sm font-bold text-gov-ink m-0">A4 Multi-Card Batch Sheet Print Preview</h3>
                <p className="text-[11px] text-gov-muted m-0">
                  Layout: Front (Left) &amp; Back (Right) per farmer · 85.60 mm × 53.98 mm Cards for Standard A4 Paper
                </p>
              </div>
              <button
                onClick={() => setShowBatchModal(false)}
                className="text-gov-muted hover:text-gov-ink p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Controls */}
            <div className="p-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50 text-xs">
              <span className="font-semibold text-gray-700">Sheet Layout:</span>
              <div className="inline-flex rounded-lg border border-gray-300 p-0.5 bg-white">
                <button
                  type="button"
                  onClick={() => setBatchSide('both')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                    batchSide === 'both' ? 'bg-[#12315B] text-white' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Front (Left) &amp; Back (Right)
                </button>
                <button
                  type="button"
                  onClick={() => setBatchSide('front')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                    batchSide === 'front' ? 'bg-[#12315B] text-white' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Front Only
                </button>
                <button
                  type="button"
                  onClick={() => setBatchSide('back')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                    batchSide === 'back' ? 'bg-[#12315B] text-white' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Back Only (QR)
                </button>
              </div>
            </div>

            {/* A4 Sheet Container */}
            <div className="p-3 sm:p-6 bg-slate-200 overflow-x-auto flex justify-center max-h-[65vh] overflow-y-auto">
              <div className="bg-white shadow-xl rounded-md w-full max-w-[210mm]">
                <A4BatchCardSheet
                  farmers={
                    selectedIds.length > 0
                      ? farmers.filter((f) => selectedIds.includes(f.id))
                      : farmers
                  }
                  qrMap={qrMap}
                  side={batchSide}
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-gov-line bg-gray-50/50 flex flex-wrap justify-between items-center gap-2">
              <span className="text-xs text-gov-muted">
                Total Farmers on Sheet: {selectedIds.length > 0 ? selectedIds.length : farmers.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowBatchModal(false)}
                  className="px-4 py-2 border border-gov-line bg-white rounded-lg text-xs font-semibold text-gov-ink hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={handlePrintBatch}
                  className="px-4 py-2 bg-[#12315B] hover:bg-[#0d2444] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs"
                >
                  <Printer size={14} />
                  <span>Print A4 Sheet</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
