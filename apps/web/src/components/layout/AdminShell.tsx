import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  FileText,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  Shield,
  ShieldCheck,
  Store,
  ClipboardCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { DevFixtureNotice } from '@/components/ui/StateViews';

const ADMIN_NAV_ITEMS = [
  { to: '/admin/overview', label: 'Admin Overview', icon: Activity },
  { to: '/admin/incidents', label: 'Incident Management', icon: ClipboardCheck, badge: '4' },
  { to: '/admin/analytics', label: 'Fraud Analytics', icon: BarChart3 },
  { to: '/admin/trust-engine', label: 'Trust Engine', icon: ShieldCheck },
  { to: '/admin/merchants', label: 'Merchant Management', icon: Store },
  { to: '/admin/alerts', label: 'Alert Management', icon: Megaphone },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: FileText },
  { to: '/admin/settings', label: 'System Settings', icon: Settings },
];

export function AdminShell() {
  const { adminSession, logoutAdmin } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = () => {
    logoutAdmin();
    navigate('/admin/login', { replace: true });
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Admin Navigation" className="p-4 flex flex-col gap-1 flex-1">
      {ADMIN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-primary text-on-primary'
                  : 'text-text-muted hover:bg-white/10 hover:text-on-deep-navy'
              }`
            }
          >
            <span className="flex items-center gap-2.5">
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{item.label}</span>
            </span>
            {item.badge ? (
              <span className="px-2 py-0.5 rounded-full bg-warning text-on-warning text-xs font-semibold tabular-nums">
                {item.badge}
              </span>
            ) : null}
          </NavLink>
        );
      })}

      <div className="mt-auto pt-4 border-t border-white/15">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold text-text-muted hover:bg-high-risk/20 hover:text-white transition-colors"
        >
          <LogOut className="w-5 h-5" aria-hidden="true" />
          <span>Sign Out Admin</span>
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface">
      {/* Desktop Deep Navy Admin Sidebar (Stitch parity) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-deep-navy text-on-deep-navy shrink-0 min-h-screen sticky top-0 h-screen">
        <div className="px-6 py-4 border-b border-white/15 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-primary text-on-primary flex items-center justify-center">
            <Shield className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-base font-semibold leading-tight">UPI Guard Admin</p>
            <p className="text-xs font-medium text-text-muted">Intelligence &amp; Review</p>
          </div>
        </div>
        {renderNavLinks()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-deep-navy/60"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-deep-navy text-on-deep-navy h-full flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary text-on-primary flex items-center justify-center">
                  <Shield className="w-4 h-4" aria-hidden="true" />
                </div>
                <span className="text-base font-semibold">UPI Guard Admin</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close admin menu"
                className="p-2 rounded-lg text-text-muted hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks(() => setDrawerOpen(false))}
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-surface-card border-b border-outline-variant px-4 lg:px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-outline-variant bg-surface-card text-on-surface"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <p className="text-base sm:text-lg font-semibold text-on-surface leading-tight">
                Operations &amp; Intelligence Console
              </p>
              <p className="text-xs font-medium text-text-secondary">
                All algorithmic scores are advisory only · Human verification enforced
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1 rounded-full bg-info-container text-on-info-container text-xs font-semibold">
              {adminSession?.role === 'admin' ? 'Admin' : 'Reviewer'}: {adminSession?.fullName}
            </span>
          </div>
        </header>

        <main className="p-4 lg:p-6 flex flex-col gap-5 max-w-7xl w-full mx-auto">
          <DevFixtureNotice compact />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
