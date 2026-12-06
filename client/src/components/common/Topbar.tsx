import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Bell, ChevronDown, LogOut, Menu, Settings } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { UserAvatar, getRoleTitle } from './UserAvatar';
import { handleLogoError } from '../../utils/branding';
import { useLanguage } from '../../context/LanguageContext';
import api from '../../services/api';

interface TopbarProps {
  onOpenMobileMenu?: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileMenu }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [notificationCount, setNotificationCount] = useState(0);
  const [latestNotification, setLatestNotification] = useState<{
    id: string;
    requestNumber: string;
    title: string;
    status: string;
  } | null>(null);
  const [seenSignature, setSeenSignature] = useState<string>(() => {
    if (!user?.id) return '';
    return localStorage.getItem(`irfa_seen_notification_${user.id}`) || '';
  });
  const notificationsRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const notificationSignature = latestNotification
    ? `${latestNotification.id}:${latestNotification.status}:${notificationCount}`
    : notificationCount > 0
    ? `count:${notificationCount}`
    : '';

  const unreadCount =
    notificationCount > 0 && notificationSignature && seenSignature === notificationSignature
      ? 0
      : notificationCount;

  const markNotificationsSeen = () => {
    if (!user?.id || !notificationSignature) return;
    localStorage.setItem(`irfa_seen_notification_${user.id}`, notificationSignature);
    setSeenSignature(notificationSignature);
  };

  useEffect(() => {
    if (!user || (user.role !== 'AGRICULTURE_OFFICE' && user.role !== 'TRADE_OFFICE')) {
      setNotificationCount(0);
      setLatestNotification(null);
      return;
    }

    let cancelled = false;
    const loadNotifications = async () => {
      try {
        const res = await api.get('/fuel-requests/notifications');
        if (!cancelled && res.data?.success) {
          setNotificationCount(Number(res.data.count || 0));
          setLatestNotification(res.data.latest || null);
        }
      } catch {
        // Keep silent if notifications fail to load
      }
    };

    loadNotifications();
    const interval = window.setInterval(loadNotifications, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [user?.role, location.pathname]);

  useEffect(() => {
    if (!isNotificationsOpen && !isAccountMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!notificationsRef.current?.contains(target)) setIsNotificationsOpen(false);
      if (!accountMenuRef.current?.contains(target)) setIsAccountMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsNotificationsOpen(false);
        setIsAccountMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isNotificationsOpen, isAccountMenuOpen]);

  if (!user) return null;

  const roleInfo = getRoleTitle(user.role, t);
  const requirementsPath =
    user.role === 'AGRICULTURE_OFFICE'
      ? '/requests'
      : user.role === 'TRADE_OFFICE'
      ? '/trade/requests'
      : null;
  const requirementsLabel =
    user.role === 'AGRICULTURE_OFFICE'
      ? t('Monthly Fuel Requests')
      : user.role === 'TRADE_OFFICE'
      ? t('Monthly Request Review')
      : t('Monthly Fuel Requirements');

  // Breadcrumb generation based on route
  const getBreadcrumb = (path: string) => {
    if (path === '/account') return `${t('Account')} / ${t('Account Settings')}`;
    if (path.includes('/monthly-requirements/')) return `${requirementsLabel} / ${t('Requirement Details')}`;
    if (path.includes('/farmers')) return `${t('Farmer Management')} / ${t('Farmer Registry')}`;
    if (path.includes('/trade/allocations')) return `${t('Trade Office')} / ${t('Station–Sub-City Allocations')}`;
    if (path.includes('/allocations')) return `${t('Farmer Management')} / ${t('Monthly Allocation')}`;
    if (path.includes('/trade/requests')) return `${t('Monthly Request Review')} / ${t('Trade Review')}`;
    if (path.includes('/requests')) return `${t('Monthly Fuel Requests')} / ${t('Submitted to Trade')}`;
    if (path.includes('/cards')) return `${t('Monthly Fuel Requests')} / ${t('Farmer Cards and QR')}`;
    if (path.includes('/trade/authorizations')) return `${t('Trade Authorization')} / ${t('Active Authorizations')}`;
    if (path.includes('/trade/stations')) return `${t('Trade Office')} / ${t('Sub-City Station Assignments')}`;
    if (path.includes('/scanner')) return `${t('Operations')} / ${t('Card and QR Verification')}`;
    if (path.includes('/transactions')) return `${t('Operations')} / ${t('Fuel Dispensing Transactions')}`;
    if (path.includes('/sysadmin/users')) return `${t('System Administration')} / ${t('User and Role Administration')}`;
    if (path.includes('/sysadmin/settings')) return `${t('System Administration')} / ${t('System Configuration')}`;
    if (path.includes('/sysadmin/audit')) return `${t('System Administration')} / ${t('Audit Records')}`;
    if (path.includes('/sysadmin/health')) return `${t('System Administration')} / ${t('System Health and Diagnostics')}`;
    if (path.includes('/reports')) {
      return `${t('Monitoring & Reports')} / ${t('Reports')}`;
    }
    return `${t('Dashboard')} / ${roleInfo.badge}`;
  };

  return (
      <header className="h-14 sm:h-16 md:h-[72px] bg-white border-b border-gov-line flex items-center justify-between px-3 sm:px-6 md:px-[30px] sticky top-0 z-30 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
        {/* Mobile Brand / Header on Left */}
        <div
          className="flex md:hidden items-center gap-2 cursor-pointer"
          onClick={() => navigate('/dashboard')}
        >
          <img
            src="/branding/dfcs-logo.png"
            alt={t("Bahir Dar City Farmers Digital Fuel Coupon System logo")}
            className="w-7 h-7 sm:w-8 sm:h-8 object-contain drop-shadow-xs shrink-0"
            onError={handleLogoError}
          />
          <div className="overflow-hidden">
            <div className="text-[10px] font-black text-gov-ink tracking-tight leading-tight max-w-[150px]">
              {t("Bahir Dar City Farmers Digital Fuel Coupon System")}
            </div>
            <div className="text-[9.5px] font-semibold text-gov-blue truncate leading-none">
              {roleInfo.badge}
            </div>
          </div>
        </div>

        {/* Desktop Breadcrumbs */}
        <div className="hidden md:flex text-[13px] text-gov-muted font-medium items-center gap-2">
          <span>{getBreadcrumb(location.pathname)}</span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3.5">
          <div ref={notificationsRef} className="relative">
            <button
              type="button"
              onClick={() => {
                const nextOpen = !isNotificationsOpen;
                setIsNotificationsOpen(nextOpen);
                setIsAccountMenuOpen(false);
                if (nextOpen) {
                  markNotificationsSeen();
                }
              }}
              aria-label={t('Open notifications')}
              aria-expanded={isNotificationsOpen}
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-gov-blue"
            >
              <Bell size={19} />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white shadow-sm">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            {isNotificationsOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                <div className="border-b border-slate-100 px-4 py-3">
                  <h2 className="text-sm font-bold text-slate-800">{t('Notifications')}</h2>
                  <p className="mt-0.5 text-xs text-slate-500">{t('Monthly requirement updates')}</p>
                </div>
                {requirementsPath ? (
                  <Link
                    to={requirementsPath}
                    onClick={() => {
                      markNotificationsSeen();
                      setIsNotificationsOpen(false);
                    }}
                    className="flex items-start gap-3 p-4 transition-colors hover:bg-slate-50"
                  >
                    <span className="mt-0.5 rounded-lg bg-blue-50 p-2 text-gov-blue">
                      <Bell size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-800">
                        <span>{requirementsLabel}</span>
                        {unreadCount > 0 && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            {unreadCount}
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                        {latestNotification
                          ? `${latestNotification.requestNumber} · ${latestNotification.status.replace(/_/g, ' ')}`
                          : t('Check the latest submission and review status.')}
                      </span>
                    </span>
                  </Link>
                ) : (
                  <div className="flex items-start gap-3 p-4">
                    <span className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-500">
                      <Bell size={16} />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-slate-800">
                        {t('Monthly Fuel Requirements')}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                        {t('Requirements are managed in the Agriculture and Trade portals.')}
                      </span>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setIsAccountMenuOpen((open) => !open);
                setIsNotificationsOpen(false);
              }}
              aria-label={t('Open account menu')}
              aria-expanded={isAccountMenuOpen}
              className="flex items-center gap-1.5 rounded-full p-1 transition-colors hover:bg-slate-100"
            >
              <UserAvatar user={user} size="sm" showIndicator />
              <ChevronDown size={14} className="text-slate-500" />
            </button>
            {isAccountMenuOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                <div className="border-b border-slate-100 px-4 py-3">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {user.fullName || user.username}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    @{user.username} · {roleInfo.badge}
                  </p>
                </div>
                <Link
                  to="/account"
                  onClick={() => setIsAccountMenuOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-3 text-sm text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Settings size={16} className="text-slate-500" />
                  {t('Account Settings')}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-2.5 border-t border-slate-100 px-4 py-3 text-left text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50"
                >
                  <LogOut size={16} />
                  {t('Sign out')}
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle Button */}
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg md:hidden transition-colors"
              title={t('Open Navigation Menu')}
            >
              <Menu size={20} />
            </button>
          )}
        </div>
      </header>
  );
};
