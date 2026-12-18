import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  History,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Store,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { DevFixtureNotice } from '@/components/ui/StateViews';

const MERCHANT_NAV_PRIMARY = [
  { to: '/merchant/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/merchant/report', label: 'Report Fraud', icon: ShieldAlert, accent: 'high-risk' as const },
  { to: '/merchant/alerts', label: 'Nearby Alerts', icon: Bell, badge: '2' },
  { to: '/merchant/map', label: 'Fraud Intelligence Map', icon: Map },
  { to: '/merchant/history', label: 'Incident History', icon: History },
  { to: '/merchant/community', label: 'Community', icon: Users },
];

const MERCHANT_NAV_SECONDARY = [
  { to: '/merchant/profile', label: 'Merchant Profile', icon: Store },
  { to: '/merchant/settings', label: 'Settings', icon: Settings },
];

export function MerchantShell() {
  const { merchantSession, language, setLanguage, logoutMerchant } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const handleLogout = () => {
    logoutMerchant();
    navigate('/login', { replace: true });
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Merchant Sidebar" className="p-4 flex flex-col gap-1 flex-1">
      {MERCHANT_NAV_PRIMARY.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                isActive
                  ? item.accent === 'high-risk'
                    ? 'bg-high-risk-container text-on-high-risk-container'
                    : 'bg-primary-container text-on-primary-container'
                  : 'text-text-secondary hover:bg-surface-secondary hover:text-on-surface'
              }`
            }
          >
            <span className="flex items-center gap-2.5">
              <Icon
                className={`w-5 h-5 ${item.accent === 'high-risk' ? 'text-high-risk' : ''}`}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </span>
            {item.badge ? (
              <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-high-risk text-on-high-risk text-xs font-semibold tabular-nums">
                {item.badge}
              </span>
            ) : null}
          </NavLink>
        );
      })}

      <div className="my-2 border-t border-outline-variant" />

      {MERCHANT_NAV_SECONDARY.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-text-secondary hover:bg-surface-secondary hover:text-on-surface'
              }`
            }
          >
            <Icon className="w-5 h-5" aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}

      <div className="mt-auto pt-4 border-t border-outline-variant">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold text-text-secondary hover:bg-high-risk-container hover:text-on-high-risk-container transition-colors"
        >
          <LogOut className="w-5 h-5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-surface-card border-r border-outline-variant shrink-0 min-h-screen sticky top-0 h-screen">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-deep-navy text-on-deep-navy flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-base font-semibold text-on-surface leading-tight">UPI Guard 2.0</p>
            <p className="text-xs font-medium text-text-secondary">Merchant Portal</p>
          </div>
        </div>
        {renderNavLinks()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-deep-navy/50"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-surface-card h-full flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-deep-navy text-on-deep-navy flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </div>
                <span className="text-base font-semibold text-on-surface">UPI Guard 2.0</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-text-secondary hover:bg-surface-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks(() => setDrawerOpen(false))}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-surface-card border-b border-outline-variant px-4 lg:px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-secondary"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative w-full">
              <Search
                className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search alerts, zones, or incident ID..."
                aria-label="Search alerts, zones, or incident ID"
                className="w-full min-h-[40px] pl-9 pr-4 py-2 rounded-lg bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              role="group"
              aria-label="Language selector"
              className="inline-flex items-center rounded-lg border border-outline-variant bg-surface-secondary p-0.5"
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  language === 'en'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-secondary hover:text-on-surface'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('ta')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  language === 'ta'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-secondary hover:text-on-surface'
                }`}
              >
                தமிழ்
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate('/merchant/alerts')}
              aria-label="Nearby alerts"
              className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-secondary"
            >
              <Bell className="w-5 h-5" aria-hidden="true" />
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-high-risk" />
            </button>

            <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-outline-variant">
              <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-xs font-semibold">
                {merchantSession?.initials ?? 'SM'}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-on-surface leading-tight">
                  {merchantSession?.shopName ?? 'Merchant Shop'}
                </span>
                <span className="text-xs text-text-secondary">
                  {merchantSession?.zone} · {merchantSession?.city}
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="p-4 lg:p-6 flex flex-col gap-5 max-w-7xl w-full mx-auto">
          <DevFixtureNotice compact />
          <Outlet context={{ searchTerm }} />
        </main>
      </div>
    </div>
  );
}
