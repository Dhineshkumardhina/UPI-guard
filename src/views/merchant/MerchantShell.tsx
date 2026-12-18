import React, { useState } from 'react';
import {
  AlertOctagon,
  ArrowLeftRight,
  Bell,
  BellRing,
  CheckCheck,
  CloudOff,
  HelpCircle,
  History,
  Home,
  LayoutDashboard,
  Map as MapIcon,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  Store,
  User,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getText } from '../../i18n';
import { MerchantPage } from '../../types';
import { LanguageToggle } from '../../components/LanguageToggle';
import { OfflineQueueBanner } from '../../components/OfflineQueueBanner';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { SevereAlertBanner } from '../../components/SevereAlertBanner';

export function MerchantShell({ children }: { children: React.ReactNode }) {
  const {
    language,
    merchantPage,
    setMerchantPage,
    setPortal,
    setAdminPage,
    merchantProfile,
    incidents,
    unreadNotifications,
    markNotificationsRead,
    searchQuery,
    setSearchQuery,
    setSelectedIncidentId,
    updateMerchantProfile,
    stopActiveAudio,
    simulateNearbySevereIncident,
    effectiveOnline,
    simulatedOffline,
    setSimulatedOffline,
    offlineReportQueue,
  } = useApp();

  const t = getText(language);
  const [notifOpen, setNotifOpen] = useState(false);

  const handleTriggerPushSimulation = () => {
    simulateNearbySevereIncident();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeAlertsCount = incidents.filter(
    (i) => i.distanceKm <= merchantProfile.alertRadiusKm && i.status !== 'flagged'
  ).length;

  const primaryNav: {
    id: MerchantPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    iconTone?: string;
  }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    {
      id: 'report',
      label: t.nav.reportFraud,
      icon: AlertOctagon,
      iconTone: 'text-high-risk',
    },
    {
      id: 'alerts',
      label: t.nav.nearbyAlerts,
      icon: BellRing,
      badge: activeAlertsCount,
    },
    { id: 'map', label: t.nav.fraudMap, icon: MapIcon },
    { id: 'history', label: t.nav.history, icon: History },
    { id: 'community', label: t.nav.community, icon: Users },
  ];

  const secondaryNav: {
    id: MerchantPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'shop', label: t.nav.myShop, icon: Store },
    { id: 'settings', label: t.nav.settings, icon: Settings },
    { id: 'support', label: t.nav.support, icon: HelpCircle },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setMerchantPage('alerts');
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-surface-card border-r border-outline-variant shrink-0 min-h-screen sticky top-0 max-h-screen">
        <button
          type="button"
          onClick={() => setPortal('landing')}
          className="px-6 py-4 border-b border-outline-variant flex items-center gap-2.5 text-left hover:bg-surface-secondary/50 transition-colors cursor-pointer"
        >
          <div className="w-9 h-9 rounded bg-deep-navy text-on-deep-navy flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-title text-base font-semibold text-on-surface leading-tight truncate">
              {t.brandName}
            </p>
            <p className="text-xs font-medium text-text-secondary truncate">
              {t.merchantPortal}
            </p>
          </div>
        </button>

        <nav
          aria-label="Merchant Sidebar"
          className="p-4 flex flex-col gap-1 flex-1 overflow-y-auto"
        >
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const isActive = merchantPage === item.id;
            const isReportActive = isActive && item.id === 'report';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMerchantPage(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isReportActive
                    ? 'bg-high-risk-container text-on-high-risk-container'
                    : isActive
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-text-secondary hover:bg-surface-secondary hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      !isActive && item.iconTone ? item.iconTone : ''
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-high-risk text-on-high-risk text-xs font-semibold tabular-nums shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="my-2 border-t border-outline-variant" />

          {secondaryNav.map((item) => {
            const Icon = item.icon;
            const isActive = merchantPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMerchantPage(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-text-secondary hover:bg-surface-secondary hover:text-on-surface'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-outline-variant flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setPortal('mobile')}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded border border-outline-variant bg-surface text-xs font-semibold text-on-surface hover:bg-surface-secondary transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-primary" />
              <span>{t.nav.mobileAppBtn}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPortal('admin');
              setAdminPage('overview');
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded border border-outline-variant bg-surface text-xs font-semibold text-on-surface hover:bg-surface-secondary transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-primary" />
              <span>{t.nav.switchAdminBtn}</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Desktop Top Header */}
        <header className="hidden lg:flex bg-surface-card border-b border-outline-variant px-6 py-3.5 items-center justify-between gap-4 sticky top-0 z-20">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-4 flex-1 max-w-md">
            <div className="relative w-full">
              <Search
                className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.nav.searchPlaceholder}
                aria-label="Search alerts"
                className="w-full min-h-[40px] pl-9 pr-4 py-2 rounded bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>
          </form>

          <div className="flex items-center gap-2.5 relative">
            <PWAInstallButton compact />

            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              aria-label={t.pwaOffline.simulateOfflineBtn}
              title={t.pwaOffline.simulateOfflineBtn}
              className={`inline-flex items-center gap-1.5 h-10 px-3 rounded border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                !effectiveOnline
                  ? 'border-warning/50 bg-warning-container text-on-warning-container'
                  : 'border-outline-variant bg-surface-card text-on-surface hover:bg-surface-secondary'
              }`}
            >
              {!effectiveOnline ? (
                <CloudOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Wifi className="w-4 h-4 text-safe shrink-0" aria-hidden="true" />
              )}
              <span className="hidden xl:inline">
                {!effectiveOnline ? t.pwaOffline.offlineLabel : t.pwaOffline.simulateOfflineBtn}
              </span>
              {offlineReportQueue.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-deep-navy text-white text-[10px] tabular-nums">
                  {offlineReportQueue.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleTriggerPushSimulation}
              aria-label={t.audioAlerts.simulatePushBtn}
              title={t.audioAlerts.simulatePushBtn}
              className="inline-flex items-center gap-1.5 h-10 px-3 rounded border border-high-risk/40 bg-high-risk-container/60 text-on-high-risk-container hover:bg-high-risk-container text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Radio className="w-4 h-4 text-high-risk shrink-0" aria-hidden="true" />
              <span>{t.audioAlerts.simulatePushBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !merchantProfile.soundboxEnabled;
                if (!next) stopActiveAudio();
                updateMerchantProfile({ soundboxEnabled: next });
              }}
              aria-label={
                merchantProfile.soundboxEnabled
                  ? t.audioAlerts.soundboxOn
                  : t.audioAlerts.soundboxMuted
              }
              title={
                merchantProfile.soundboxEnabled
                  ? t.audioAlerts.soundboxOn
                  : t.audioAlerts.soundboxMuted
              }
              className={`inline-flex items-center gap-1.5 h-10 px-3 rounded border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                merchantProfile.soundboxEnabled
                  ? 'border-outline-variant bg-surface-card text-on-surface hover:bg-surface-secondary'
                  : 'border-warning/40 bg-warning-container text-on-warning-container'
              }`}
            >
              {merchantProfile.soundboxEnabled ? (
                <Volume2 className="w-4 h-4 text-primary" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
              <span className="hidden xl:inline">
                {merchantProfile.soundboxEnabled
                  ? t.audioAlerts.soundboxOn
                  : t.audioAlerts.soundboxMuted}
              </span>
            </button>

            <LanguageToggle />

            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label={`Notifications (${unreadNotifications} unread)`}
              className="relative inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-secondary cursor-pointer"
            >
              <Bell className="w-5 h-5" aria-hidden="true" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-high-risk" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 bg-surface-card border border-outline-variant rounded-md shadow-lg z-40 overflow-hidden">
                <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
                  <span className="text-sm font-semibold text-on-surface">
                    {t.nav.nearbyAlerts}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      markNotificationsRead();
                      setNotifOpen(false);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{t.nav.markRead}</span>
                  </button>
                </div>
                <div className="divide-y divide-outline-variant max-h-72 overflow-y-auto">
                  {incidents.slice(0, 4).map((inc) => (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => {
                        setSelectedIncidentId(inc.id);
                        setNotifOpen(false);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-surface transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-on-surface">{inc.title}</p>
                      <p className="text-xs text-text-secondary mt-0.5">
                        {inc.zone} · {inc.distanceLabel} · {inc.timeAgoLabel}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMerchantPage('shop')}
              className="flex items-center gap-2.5 pl-3 border-l border-outline-variant text-left hover:opacity-80 cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-xs font-semibold shrink-0">
                {merchantProfile.initials}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-on-surface whitespace-nowrap">
                  {merchantProfile.shopName}
                </span>
                <span className="text-xs text-text-secondary whitespace-nowrap">
                  {merchantProfile.zone} · {merchantProfile.city}
                </span>
              </div>
            </button>
          </div>
        </header>

        {/* Mobile Top App Bar (matches Merchant_Mobile___Home_Dashboard.html) */}
        <header className="flex lg:hidden bg-surface-card border-b border-outline-variant px-4 py-2.5 items-center justify-between gap-2 sticky top-0 z-20">
          <button
            type="button"
            onClick={() => setMerchantPage('dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded bg-deep-navy text-on-deep-navy flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-title text-sm font-semibold text-on-surface leading-tight">
                UPI Guard
              </p>
              <p className="text-xs text-text-secondary">
                {merchantProfile.zone} · {merchantProfile.city}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              aria-label={t.pwaOffline.simulateOfflineBtn}
              title={t.pwaOffline.simulateOfflineBtn}
              className={`relative w-10 h-10 rounded border flex items-center justify-center cursor-pointer shrink-0 ${
                !effectiveOnline
                  ? 'border-warning/50 bg-warning-container text-on-warning-container'
                  : 'border-outline-variant bg-surface-card text-safe'
              }`}
            >
              {!effectiveOnline ? (
                <CloudOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Wifi className="w-4 h-4" aria-hidden="true" />
              )}
              {offlineReportQueue.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-deep-navy text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {offlineReportQueue.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleTriggerPushSimulation}
              aria-label={t.audioAlerts.simulatePushBtn}
              title={t.audioAlerts.simulatePushBtn}
              className="w-10 h-10 rounded border border-high-risk/40 bg-high-risk-container/60 text-high-risk hover:bg-high-risk-container flex items-center justify-center cursor-pointer shrink-0"
            >
              <Radio className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !merchantProfile.soundboxEnabled;
                if (!next) stopActiveAudio();
                updateMerchantProfile({ soundboxEnabled: next });
              }}
              aria-label="Toggle soundbox audio"
              className={`w-10 h-10 rounded border flex items-center justify-center cursor-pointer ${
                merchantProfile.soundboxEnabled
                  ? 'border-outline-variant bg-surface-card text-primary'
                  : 'border-warning/40 bg-warning-container text-on-warning-container'
              }`}
            >
              {merchantProfile.soundboxEnabled ? (
                <Volume2 className="w-5 h-5" />
              ) : (
                <VolumeX className="w-5 h-5" />
              )}
            </button>
            <LanguageToggle compact />
            <button
              type="button"
              onClick={() => {
                markNotificationsRead();
                setMerchantPage('alerts');
              }}
              aria-label="Notifications"
              className="relative w-10 h-10 rounded border border-outline-variant bg-surface-card flex items-center justify-center text-on-surface cursor-pointer"
            >
              <Bell className="w-5 h-5" aria-hidden="true" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-high-risk" />
              )}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full">
          <OfflineQueueBanner />
          <SevereAlertBanner />
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (matches Merchant_Mobile___Home_Dashboard.html) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 bg-surface-card border-t border-outline-variant px-2 py-1.5 grid grid-cols-5 items-center z-30"
      >
        <button
          type="button"
          onClick={() => setMerchantPage('dashboard')}
          className={`flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
            merchantPage === 'dashboard' ? 'text-primary' : 'text-text-secondary'
          }`}
        >
          <Home className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] font-semibold">{t.nav.mobileTabs.home}</span>
        </button>
        <button
          type="button"
          onClick={() => setMerchantPage('alerts')}
          className={`flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
            merchantPage === 'alerts' ? 'text-primary' : 'text-text-secondary'
          }`}
        >
          <Bell className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] font-semibold">{t.nav.mobileTabs.alerts}</span>
        </button>
        <button
          type="button"
          onClick={() => setMerchantPage('report')}
          className="flex flex-col items-center gap-0.5 -mt-4 cursor-pointer"
        >
          <span className="w-12 h-12 rounded-full bg-high-risk text-on-high-risk shadow-md flex items-center justify-center">
            <AlertOctagon className="w-6 h-6" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-semibold text-high-risk">
            {t.nav.mobileTabs.report}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMerchantPage('map')}
          className={`flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
            merchantPage === 'map' ? 'text-primary' : 'text-text-secondary'
          }`}
        >
          <MapIcon className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] font-semibold">{t.nav.mobileTabs.map}</span>
        </button>
        <button
          type="button"
          onClick={() => setMerchantPage('shop')}
          className={`flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
            merchantPage === 'shop' || merchantPage === 'settings'
              ? 'text-primary'
              : 'text-text-secondary'
          }`}
        >
          <User className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] font-semibold">{t.nav.mobileTabs.profile}</span>
        </button>
      </nav>
    </div>
  );
}
