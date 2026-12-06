import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { User, FuelStation } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Plus, UserPlus, KeyRound, RefreshCw, X, AlertCircle, Pencil } from 'lucide-react';
import { formatEthiopianDate } from '../../utils/ethiopianCalendar';
import { useLanguage } from '../../context/LanguageContext';

export const UsersPage: React.FC = () => {
  const { t, language } = useLanguage();
  const [users, setUsers] = useState<any[]>([]);
  const [stations, setStations] = useState<FuelStation[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Create Form State
  const [createData, setCreateData] = useState({
    username: '',
    email: '',
    password: '',
    fullName: '',
    role: 'AGRICULTURE_OFFICE',
    fuelStationId: '',
  });

  // Edit Form State
  const [editData, setEditData] = useState({
    fullName: '',
    email: '',
    role: 'AGRICULTURE_OFFICE',
    fuelStationId: '',
  });

  const [newPassword, setNewPassword] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resUsers, resStations] = await Promise.all([
        api.get('/system/users'),
        api.get('/meta/stations'),
      ]);

      if (resUsers.data.success) setUsers(resUsers.data.users);
      if (resStations.data.success) {
        setStations(resStations.data.stations);
        if (resStations.data.stations.length > 0) {
          setCreateData((prev) => ({ ...prev, fuelStationId: resStations.data.stations[0].id }));
        }
      }
    } catch (err) {
      console.error('Failed to load users', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createData.role === 'STATION_ADMIN' && !createData.fuelStationId) {
      setModalError(t('Please select a Fuel Station for this Fuel Station Representative.'));
      return;
    }
    setFormLoading(true);
    setModalError(null);

    try {
      const res = await api.post('/system/users', {
        ...createData,
        fuelStationId: createData.role === 'STATION_ADMIN' ? createData.fuelStationId : null,
      });

      if (res.data.success) {
        setShowCreateModal(false);
        setCreateData({
          username: '',
          email: '',
          password: '',
          fullName: '',
          role: 'AGRICULTURE_OFFICE',
          fuelStationId: stations[0]?.id || '',
        });
        fetchData();
      }
    } catch (err: any) {
      setModalError(err.response?.data?.message || t('Failed to create user'));
    } finally {
      setFormLoading(false);
    }
  };

  const openEditModal = (userToEdit: any) => {
    setSelectedUser(userToEdit);
    setEditData({
      fullName: userToEdit.fullName || '',
      email: userToEdit.email || '',
      role: userToEdit.role || 'AGRICULTURE_OFFICE',
      fuelStationId: userToEdit.fuelStationId || stations[0]?.id || '',
    });
    setModalError(null);
    setShowEditModal(true);
  };

  const handleEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    if (editData.role === 'STATION_ADMIN' && !editData.fuelStationId) {
      setModalError(t('Please assign a Fuel Station for Fuel Station Representative.'));
      return;
    }
    setFormLoading(true);
    setModalError(null);

    try {
      const res = await api.put(`/system/users/${selectedUser.id}`, {
        fullName: editData.fullName.trim(),
        email: editData.email.trim(),
        role: editData.role,
        fuelStationId: editData.role === 'STATION_ADMIN' ? editData.fuelStationId : null,
      });

      if (res.data.success) {
        setShowEditModal(false);
        setSelectedUser(null);
        fetchData();
      }
    } catch (err: any) {
      setModalError(err.response?.data?.message || t('Failed to update user'));
    } finally {
      setFormLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    if (!newPassword || newPassword.length < 6) {
      setModalError(t('New password must be at least 6 characters long.'));
      return;
    }

    setFormLoading(true);
    setModalError(null);

    try {
      const res = await api.post(`/system/users/${selectedUser.id}/reset-password`, {
        newPassword,
      });

      if (res.data.success) {
        setShowResetModal(false);
        setNewPassword('');
        alert(`${t('Password for')} "${selectedUser.username}" ${t('has been updated successfully!')}`);
      }
    } catch (err: any) {
      setModalError(err.response?.data?.message || t('Failed to reset password'));
    } finally {
      setFormLoading(false);
    }
  };

  const toggleUserStatus = async (userToToggle: any) => {
    try {
      await api.put(`/system/users/${userToToggle.id}`, {
        fullName: userToToggle.fullName,
        email: userToToggle.email || '',
        role: userToToggle.role,
        officeId: userToToggle.officeId || null,
        fuelStationId: userToToggle.fuelStationId || null,
        isActive: !userToToggle.isActive,
      });
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || t('Failed to update user status'));
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gov-ink mb-1">
            {t('User and Role Administration')}
          </h1>
          <p className="text-xs text-gov-muted">
            {t('Configure system accounts, assign role permissions and scope users to offices or fuel stations')}
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="bg-gov-blue hover:bg-gov-blueHover text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
        >
          <Plus size={14} />
          <span>{t('Create User')}</span>
        </button>
      </div>

      {/* Mobile Card List View (Visible on screens < sm) */}
      <div className="block sm:hidden space-y-3">
        {users.map((u) => (
          <div key={u.id} className="bg-white border border-gov-line rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-3 pb-2 border-b border-gray-100">
              <div className="min-w-0">
                <div className="font-semibold text-gov-ink break-words">{u.fullName}</div>
                <div className="text-[10px] font-mono text-gov-muted break-all">{u.username}</div>
              </div>
              <StatusBadge status={u.isActive ? 'ACTIVE' : 'SUSPENDED'} />
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-gov-muted shrink-0">{t('Assigned Role')}</span>
                <span className="font-medium text-gov-blue text-right break-words">{u.role.replace(/_/g, ' ')}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gov-muted shrink-0">{t('Office / Station Scope')}</span>
                <span className="text-gov-ink text-right break-words">{u.fuelStation?.name || u.office?.name || t('Central Administration')}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gov-muted shrink-0">{t('Last Login')}</span>
                <span className="text-gov-ink text-right">
                  {u.lastLoginAt ? formatEthiopianDate(u.lastLoginAt, true, language) : t('Never logged in')}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-dashed border-gray-100">
              <button
                onClick={() => openEditModal(u)}
                className="border border-gov-line hover:bg-gray-100 text-gov-ink px-2 py-1 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1"
              >
                <Pencil size={12} />
                <span>{t('Edit')}</span>
              </button>
              <button
                onClick={() => toggleUserStatus(u)}
                className="text-xs text-gov-muted hover:text-gov-ink underline font-semibold px-1"
              >
                {u.isActive ? t('Suspend') : t('Activate')}
              </button>
              <button
                onClick={() => {
                  setSelectedUser(u);
                  setShowResetModal(true);
                }}
                className="border border-gov-line hover:bg-gray-100 text-gov-ink px-2 py-1 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1"
              >
                <KeyRound size={12} />
                <span>{t('Reset Pwd')}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop & Tablet Table (Visible on sm+) */}
      <div className="hidden sm:block bg-white border border-gov-line rounded-[13px] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gov-line bg-gray-50/50">
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('User')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('Assigned Role')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('Office / Station Scope')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('Account Status')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider">
                  {t('Last Login')}
                </th>
                <th className="p-3 text-[10px] font-bold text-gov-muted uppercase tracking-wider text-right">
                  {t('Action')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="p-3 font-semibold text-gov-ink">
                    <div>{u.fullName}</div>
                    <div className="text-[10px] font-mono text-gov-muted">{u.username}</div>
                  </td>
                  <td className="p-3 font-medium text-gov-blue">
                    {u.role.replace(/_/g, ' ')}
                  </td>
                  <td className="p-3 text-gov-muted">
                    {u.fuelStation?.name || u.office?.name || t('Central Administration')}
                  </td>
                  <td className="p-3">
                    <StatusBadge status={u.isActive ? 'ACTIVE' : 'SUSPENDED'} />
                  </td>
                  <td className="p-3 text-gov-muted">
                    {u.lastLoginAt ? formatEthiopianDate(u.lastLoginAt, true, language) : t('Never logged in')}
                  </td>
                  <td className="p-3 text-right space-x-2 whitespace-nowrap">
                    <button
                      onClick={() => openEditModal(u)}
                      className="border border-gov-line hover:bg-gray-100 text-gov-ink px-2 py-1 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Pencil size={12} />
                      <span>{t('Edit')}</span>
                    </button>
                    <button
                      onClick={() => toggleUserStatus(u)}
                      className="text-xs text-gov-muted hover:text-gov-ink underline font-semibold"
                    >
                      {u.isActive ? t('Suspend') : t('Activate')}
                    </button>
                    <button
                      onClick={() => {
                        setSelectedUser(u);
                        setShowResetModal(true);
                      }}
                      className="border border-gov-line hover:bg-gray-100 text-gov-ink px-2 py-1 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <KeyRound size={12} />
                      <span>{t('Reset Pwd')}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE USER MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] border border-gov-line shadow-2xl overflow-y-auto">
            <div className="p-4 sm:p-5 border-b border-gov-line flex justify-between items-center gap-3 bg-gray-50/50">
              <h3 className="text-sm font-bold text-gov-ink m-0 min-w-0 break-words">{t('Create New System User')}</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-gov-muted hover:text-gov-ink">
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="m-5 mb-0 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle size={15} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleCreateUser} className="p-4 sm:p-5 space-y-3.5 text-xs">
              <div>
                <label className="block text-xs font-semibold text-[#526177] mb-1">{t('Username *')}</label>
                <input
                  type="text"
                  required
                  value={createData.username}
                  onChange={(e) => setCreateData({ ...createData, username: e.target.value })}
                  placeholder={t('e.g. station2.operator')}
                  className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#526177] mb-1">{t('Full Name *')}</label>
                <input
                  type="text"
                  required
                  value={createData.fullName}
                  onChange={(e) => setCreateData({ ...createData, fullName: e.target.value })}
                  placeholder={t('e.g. Solomon Kassa')}
                  className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#526177] mb-1">{t('Initial Password *')}</label>
                <input
                  type="password"
                  required
                  value={createData.password}
                  onChange={(e) => setCreateData({ ...createData, password: e.target.value })}
                  placeholder={t('Minimum 6 characters')}
                  className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#526177] mb-1">{t('User Role *')}</label>
                <select
                  value={createData.role}
                  onChange={(e) => setCreateData({ ...createData, role: e.target.value })}
                  className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                >
                  <option value="AGRICULTURE_OFFICE">{t('Agriculture Office')}</option>
                  <option value="TRADE_OFFICE">{t('Trade Office')}</option>
                  <option value="STATION_ADMIN">{t('Fuel Station Representative')}</option>
                  <option value="SYSTEM_ADMIN">{t('System Administrator')}</option>
                </select>
              </div>

              {createData.role === 'STATION_ADMIN' && (
                <div>
                  <label className="block text-xs font-semibold text-[#526177] mb-1">{t('Assign to Fuel Station *')}</label>
                  <select
                    value={createData.fuelStationId}
                    onChange={(e) => setCreateData({ ...createData, fuelStationId: e.target.value })}
                    className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                  >
                    {stations.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.location})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-2 flex flex-wrap justify-end gap-2 border-t border-gov-line">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-gov-line rounded-lg text-xs font-semibold text-gov-ink hover:bg-gray-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-4 py-2 bg-gov-blue hover:bg-gov-blueHover text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  {formLoading ? t('Creating...') : t('Create Account')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {showEditModal && selectedUser && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] border border-gov-line shadow-2xl overflow-y-auto">
            <div className="p-4 sm:p-5 border-b border-gov-line flex justify-between items-center gap-3 bg-gray-50/50">
              <h3 className="text-sm font-bold text-gov-ink m-0 min-w-0 break-words">{t('Edit User')}: @{selectedUser.username}</h3>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setModalError(null);
                }}
                className="text-gov-muted hover:text-gov-ink"
              >
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="m-5 mb-0 bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle size={15} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleEditUser} className="p-4 sm:p-5 space-y-3.5 text-xs">
              <div>
                <label className="block text-xs font-semibold text-[#526177] mb-1">{t('Full Name *')}</label>
                <input
                  type="text"
                  required
                  value={editData.fullName}
                  onChange={(e) => setEditData({ ...editData, fullName: e.target.value })}
                  className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#526177] mb-1">{t('Email (Optional)')}</label>
                <input
                  type="email"
                  value={editData.email}
                  onChange={(e) => setEditData({ ...editData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#526177] mb-1">{t('User Role *')}</label>
                <select
                  value={editData.role}
                  onChange={(e) => setEditData({ ...editData, role: e.target.value })}
                  className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                >
                  <option value="AGRICULTURE_OFFICE">{t('Agriculture Office')}</option>
                  <option value="TRADE_OFFICE">{t('Trade Office')}</option>
                  <option value="STATION_ADMIN">{t('Fuel Station Representative')}</option>
                  <option value="SYSTEM_ADMIN">{t('System Administrator')}</option>
                </select>
              </div>

              {editData.role === 'STATION_ADMIN' && (
                <div>
                  <label className="block text-xs font-semibold text-[#526177] mb-1">{t('Assign to Fuel Station *')}</label>
                  <select
                    required
                    value={editData.fuelStationId}
                    onChange={(e) => setEditData({ ...editData, fuelStationId: e.target.value })}
                    className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                  >
                    <option value="">{t('Select Fuel Station...')}</option>
                    {stations.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.location})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-2 flex flex-wrap justify-end gap-2 border-t border-gov-line">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditModal(false);
                    setModalError(null);
                  }}
                  className="px-4 py-2 border border-gov-line rounded-lg text-xs font-semibold text-gov-ink hover:bg-gray-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-4 py-2 bg-gov-blue hover:bg-gov-blueHover text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  {formLoading ? t('Saving...') : t('Save Changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {showResetModal && selectedUser && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] border border-gov-line shadow-2xl overflow-y-auto">
            <div className="p-4 border-b border-gov-line flex justify-between items-center gap-3 bg-gray-50/50">
              <h3 className="text-xs font-bold text-gov-ink m-0 min-w-0 break-words">{t('Reset Password')}: {selectedUser.username}</h3>
              <button
                onClick={() => {
                  setShowResetModal(false);
                  setModalError(null);
                }}
                className="text-gov-muted hover:text-gov-ink"
              >
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="m-4 mb-0 bg-red-50 border border-red-200 text-red-700 p-2.5 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleResetPassword} className="p-4 sm:p-5 space-y-3 text-xs">
              <div>
                <label className="block text-xs font-semibold text-[#526177] mb-1">{t('New Password *')}</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t('Enter new password (min. 6 chars)')}
                  className="w-full px-3 py-2 border border-gov-line rounded-lg text-xs bg-white focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-gov-muted">{t('Must be at least 6 characters long.')}</p>
              </div>

              <div className="pt-2 flex flex-wrap justify-end gap-2 border-t border-gov-line">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetModal(false);
                    setModalError(null);
                  }}
                  className="px-4 py-2 border border-gov-line rounded-lg text-xs font-semibold text-gov-ink hover:bg-gray-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-4 py-2 bg-gov-blue hover:bg-gov-blueHover text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  {formLoading ? t('Resetting...') : t('Save Password')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
