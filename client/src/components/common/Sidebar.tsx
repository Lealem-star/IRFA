import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { UserAvatar, getRoleTitle } from './UserAvatar';
import { ProfileModal } from '../profile/ProfileModal';
import { handleLogoError } from '../../utils/branding';
import {
  LayoutDashboard,
  Users,
  QrCode,
  FileText,
  ClipboardCheck,
  Building2,
  ScanLine,
  Receipt,
  Settings,
  Shield,
  Activity,
  LogOut,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  if (!user) return null;

  const roleNavConfig: Record<
    string,
    { group: string; items: { label: string; path: string; icon: React.ReactNode }[] }[]
  > = {
    AGRICULTURE_OFFICE: [
      {
        group: 'OVERVIEW',
        items: [{ label: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard size={17} /> }],
      },
      {
        group: 'FARMER MANAGEMENT',
        items: [
          { label: 'Farmer Registry', path: '/farmers', icon: <Users size={17} /> },
        ],
      },
      {
        group: 'MONTHLY OPERATIONS',
        items: [
          { label: 'Monthly Fuel Requirements', path: '/requests', icon: <ClipboardCheck size={17} /> },
          { label: 'Farmer Cards / QR', path: '/cards', icon: <QrCode size={17} /> },
        ],
      },
      {
        group: 'MONITORING',
        items: [{ label: 'Reports & Audit', path: '/reports', icon: <FileText size={17} /> }],
      },
    ],
    TRADE_OFFICE: [
      {
        group: 'OPERATIONS',
        items: [
          { label: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard size={17} /> },
          { label: 'Monthly Fuel Requirements', path: '/trade/requests', icon: <ClipboardCheck size={17} /> },
          { label: 'Sub-City / Fuel Station Assignment', path: '/trade/stations', icon: <Building2 size={17} /> },
          { label: 'Reports', path: '/reports', icon: <FileText size={17} /> },
        ],
      },
    ],
    STATION_ADMIN: [
      {
        group: 'OPERATIONS',
        items: [
          { label: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard size={17} /> },
          { label: 'QR Verification', path: '/scanner', icon: <ScanLine size={17} /> },
          { label: 'Fuel Transactions', path: '/transactions', icon: <Receipt size={17} /> },
          { label: 'Fuel Shortages', path: '/shortages', icon: <AlertTriangle size={17} /> },
        ],
      },
    ],
    SYSTEM_ADMIN: [
      {
        group: 'SYSTEM',
        items: [
          { label: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard size={17} /> },
          { label: 'Users & Roles', path: '/sysadmin/users', icon: <UserCheck size={17} /> },
          { label: 'System Settings', path: '/sysadmin/settings', icon: <Settings size={17} /> },
          { label: 'Technical Audit Logs', path: '/sysadmin/audit', icon: <Shield size={17} /> },
          { label: 'System Health', path: '/sysadmin/health', icon: <Activity size={17} /> },
        ],
      },
    ],
  };

  const navGroups = roleNavConfig[user.role] || [];

  return (
    <aside className="hidden md:flex w-[248px] bg-[#14243b] text-white p-[22px_16px] flex-col min-h-screen shrink-0 border-r border-[#31435a]">
      {/* Brand */}
      <div className="flex items-center gap-3 pb-6 border-b border-[#31435a] cursor-pointer" onClick={() => navigate('/dashboard')}>
        <img
          src="/branding/dfcs-logo.png"
          alt="Bahir Dar's Farmer Digital Fuel Coupon System logo"
          className="w-10 h-10 object-contain drop-shadow-sm shrink-0"
          onError={handleLogoError}
        />
        <div className="overflow-hidden">
          <h2 className="text-[11px] font-bold leading-tight m-0 text-white tracking-tight">Bahir Dar's Farmer Digital Fuel Coupon System</h2>
          <p className="text-[10px] text-[#aebbd0] m-0 mt-0.5 truncate font-medium">የባሕር ዳር ከተማ አስተዳደር ግብርና መምሪያ</p>
          <p className="text-[9px] text-[#7a8ea8] m-0 leading-tight truncate">
            {user.role === 'STATION_ADMIN'
              ? (user.fuelStation?.name || 'Fuel Station Portal')
              : user.role === 'TRADE_OFFICE'
              ? 'Office of Trade & Market'
              : user.role === 'SYSTEM_ADMIN'
              ? 'System Administration'
              : 'Office of Agriculture'}
          </p>
        </div>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 mt-4 space-y-5 overflow-y-auto">
        {navGroups.map((group, idx) => (
          <div key={idx}>
            <div className="text-[10px] tracking-[1.4px] text-[#8094af] px-2.5 pb-2 uppercase font-semibold">
              {group.group}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center gap-3 w-full px-3 py-2.5 rounded-[10px] text-[13px] font-medium transition-colors ${isActive
                      ? 'bg-[#244465] text-white shadow-sm'
                      : 'text-[#c8d4e5] hover:bg-[#223b5a] hover:text-white'
                    }`
                  }
                >
                  <span className="w-5 grid place-items-center">{item.icon}</span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom User Profile Section */}
      <div className="pt-4 mt-auto border-t border-[#31435a] space-y-2">
        <button
          type="button"
          onClick={() => setIsProfileOpen(true)}
          className="w-full text-left p-2.5 rounded-[12px] bg-[#1c324e]/80 hover:bg-[#244166] border border-[#314a6b]/60 transition-all flex items-center gap-2.5 group cursor-pointer"
          title="Manage Account Profile"
        >
          <UserAvatar user={user} size="sm" showIndicator={true} />
          <div className="overflow-hidden flex-1">
            <div className="text-[12px] font-bold text-white truncate leading-tight group-hover:text-blue-200 transition-colors">
              {user.fullName || user.username}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-[10px] text-[#9bb1ce] font-mono truncate leading-none">
                @{user.username}
              </span>
              <span className="bg-[#244465] text-[#93c5fd] text-[9px] px-1.5 py-0.5 rounded font-semibold border border-[#3b5d88]/40 leading-none">
                {getRoleTitle(user.role).badge}
              </span>
            </div>
          </div>
        </button>

        <button
          onClick={logout}
          className="flex items-center gap-3 w-full px-3 py-2 rounded-[10px] text-[12px] font-medium text-[#fca5a5] hover:bg-[#31202b] hover:text-[#fecaca] transition-colors"
        >
          <LogOut size={15} />
          <span>Sign Out</span>
        </button>
      </div>

      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
    </aside>
  );
};
