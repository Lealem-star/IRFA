import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { handleLogoError } from '../../utils/branding';
import { useLanguage } from '../../context/LanguageContext';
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
  UserCheck,
  AlertTriangle,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useLanguage();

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
          { label: 'Monthly Fuel Requests', path: '/requests', icon: <ClipboardCheck size={17} /> },
          { label: 'Farmer Cards and QR', path: '/cards', icon: <QrCode size={17} /> },
        ],
      },
      {
        group: 'MONITORING',
        items: [
          { label: 'Reports', path: '/reports', icon: <FileText size={17} /> },
          { label: 'Offline Reconciliation', path: '/reconciliation', icon: <Shield size={17} /> },
        ],
      },
    ],
    TRADE_OFFICE: [
      {
        group: 'OPERATIONS',
        items: [
          { label: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard size={17} /> },
          { label: 'Monthly Request Review', path: '/trade/requests', icon: <ClipboardCheck size={17} /> },
          { label: 'Sub-City Station Assignments', path: '/trade/stations', icon: <Building2 size={17} /> },
          { label: 'Fuel Station Representatives', path: '/trade/representatives', icon: <UserCheck size={17} /> },
          { label: 'Offline Reconciliation', path: '/reconciliation', icon: <Shield size={17} /> },
          { label: 'Reports', path: '/reports', icon: <FileText size={17} /> },
        ],
      },
    ],
    STATION_ADMIN: [
      {
        group: 'OPERATIONS',
        items: [
          { label: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard size={17} /> },
          { label: 'Card and QR Verification', path: '/scanner', icon: <ScanLine size={17} /> },
          { label: 'Fuel Dispensing Transactions', path: '/transactions', icon: <Receipt size={17} /> },
          { label: 'Offline Reconciliation', path: '/reconciliation', icon: <Shield size={17} /> },
        ],
      },
    ],
    SYSTEM_ADMIN: [
      {
        group: 'SYSTEM',
        items: [
          { label: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard size={17} /> },
          { label: 'User and Role Administration', path: '/sysadmin/users', icon: <UserCheck size={17} /> },
          { label: 'System Configuration', path: '/sysadmin/settings', icon: <Settings size={17} /> },
          { label: 'Audit Records', path: '/sysadmin/audit', icon: <Shield size={17} /> },
          { label: 'Offline Reconciliation', path: '/reconciliation', icon: <Shield size={17} /> },
          { label: 'System Health and Diagnostics', path: '/sysadmin/health', icon: <Activity size={17} /> },
        ],
      },
    ],
  };

  const navGroups = [
    ...(roleNavConfig[user.role] || []),
    {
      group: 'ACCOUNT',
      items: [{ label: 'Account Settings', path: '/account', icon: <Settings size={17} /> }],
    },
  ];

  return (
    <aside className="hidden md:flex w-[248px] bg-[#14243b] text-white p-[22px_16px] flex-col min-h-screen shrink-0 border-r border-[#31435a]">
      {/* Brand */}
      <div className="flex items-center gap-3 pb-6 border-b border-[#31435a] cursor-pointer" onClick={() => navigate('/dashboard')}>
        <img
          src="/branding/dfcs-logo.png"
          alt={t("Bahir Dar City Farmers Digital Fuel Coupon System logo")}
          className="w-10 h-10 object-contain drop-shadow-sm shrink-0"
          onError={handleLogoError}
        />
        <div className="overflow-hidden">
          <h2 className="text-[11px] font-bold leading-tight m-0 text-white tracking-tight">{t("Bahir Dar City Farmers Digital Fuel Coupon System")}</h2>
          <p className="text-[10px] text-[#aebbd0] m-0 mt-0.5 truncate font-medium">{t('Bahir Dar City Administration Agriculture Office')}</p>
          <p className="text-[9px] text-[#7a8ea8] m-0 leading-tight truncate">
            {user.role === 'STATION_ADMIN'
              ? (user.fuelStation?.name || t('Fuel Station Portal'))
              : user.role === 'TRADE_OFFICE'
              ? t('Office of Trade & Market')
              : user.role === 'SYSTEM_ADMIN'
              ? t('System Administration')
              : t('Office of Agriculture')}
          </p>
        </div>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 mt-4 space-y-5 overflow-y-auto">
        {navGroups.map((group, idx) => (
          <div key={idx}>
            <div className="text-[10px] tracking-[1.4px] text-[#8094af] px-2.5 pb-2 uppercase font-semibold">
              {t(group.group)}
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
                  <span>{t(item.label)}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

    </aside>
  );
};
