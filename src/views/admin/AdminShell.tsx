import React from 'react';
import {
  Activity,
  ArrowLeftRight,
  ClipboardCheck,
  FileSearch,
  FileText,
  Megaphone,
  Network,
  Settings,
  ShieldCheck,
  Smartphone,
  Store,
  UserCog,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getText } from '../../i18n';
import { AdminPage } from '../../types';
import { LanguageToggle } from '../../components/LanguageToggle';

export function AdminShell({ children }: { children: React.ReactNode }) {
  const {
    language,
    adminPage,
    setAdminPage,
    setPortal,
    setMerchantPage,
    incidents,
  } = useApp();
  const t = getText(language);

  const underReviewCount =
    16 + incidents.filter((i) => i.status === 'under_review').length;

  const navItems: {
    id: AdminPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'overview', label: t.admin.nav.overview, icon: Activity },
    {
      id: 'incidents',
      label: t.admin.nav.incidents,
      icon: ClipboardCheck,
      badge: underReviewCount,
    },
    { id: 'review', label: t.admin.nav.review, icon: FileSearch },
    { id: 'analytics', label: t.admin.nav.analytics, icon: Network },
    { id: 'trust', label: t.admin.nav.trust, icon: ShieldCheck },
    { id: 'merchants', label: t.admin.nav.merchants, icon: Store },
    { id: 'alerts', label: t.admin.nav.alerts, icon: Megaphone },
    { id: 'audit', label: t.admin.nav.audit, icon: FileText },
    { id: 'settings', label: t.admin.nav.settings, icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface">
      {/* Deep Navy Admin Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-deep-navy text-on-deep-navy shrink-0 min-h-screen sticky top-0 max-h-screen">
        <button
          type="button"
          onClick={() => setPortal('landing')}
          className="px-6 py-4 border-b border-on-deep-navy/15 flex items-center gap-2.5 text-left hover:bg-on-deep-navy/5 transition-colors cursor-pointer"
        >
          <div className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
            <UserCog className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-title text-base font-semibold leading-tight truncate">
              {t.adminPortal}
            </p>
            <p className="text-xs text-text-muted truncate">{t.adminSub}</p>
          </div>
        </button>

        <nav
          aria-label="Admin Navigation"
          className="p-4 flex flex-col gap-1 flex-1 overflow-y-auto"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = adminPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAdminPage(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-text-muted hover:bg-on-deep-navy/10 hover:text-on-deep-navy'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && (
                  <span className="px-2 py-0.5 rounded-full bg-warning text-on-warning text-xs font-semibold tabular-nums shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-on-deep-navy/15 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setPortal('merchant');
              setMerchantPage('dashboard');
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded border border-on-deep-navy/20 text-xs font-semibold text-on-deep-navy hover:bg-on-deep-navy/10 transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>{t.admin.merchantViewBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => setPortal('mobile')}
            className="w-full flex items-center gap-2 px-3 py-2 rounded border border-on-deep-navy/20 text-xs font-semibold text-on-deep-navy hover:bg-on-deep-navy/10 transition-colors cursor-pointer"
          >
            <Smartphone className="w-4 h-4" />
            <span>{t.admin.mobileAppBtn}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-surface-card border-b border-outline-variant px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
          <div>
            <h1 className="font-title text-lg sm:text-xl font-semibold text-on-surface">
              {t.admin.headerTitle}
            </h1>
            <p className="text-xs font-medium text-text-secondary">
              {t.admin.headerSub}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="lg:hidden">
              <button
                type="button"
                onClick={() => setPortal('merchant')}
                className="px-3 py-1.5 rounded border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer"
              >
                {t.merchantPortal}
              </button>
            </div>
            <LanguageToggle compact />
            <span className="px-3 py-1 rounded bg-info-container text-on-info-container text-xs font-semibold whitespace-nowrap">
              {t.admin.reviewer}
            </span>
          </div>
        </header>

        {/* Mobile/Tablet Admin Sub-Nav */}
        <div className="lg:hidden bg-surface-card border-b border-outline-variant px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAdminPage(item.id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap cursor-pointer ${
                adminPage === item.id
                  ? 'bg-deep-navy text-on-deep-navy'
                  : 'bg-surface-secondary text-text-secondary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 w-full">{children}</main>
      </div>
    </div>
  );
}
