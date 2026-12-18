import { useState } from 'react';
import {
  BellRing,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Hourglass,
  Languages,
  LineChart,
  Map as MapIcon,
  MapPin,
  Megaphone,
  Network,
  ShieldAlert,
  ShieldCheck,
  ShieldEllipsis,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getText } from '../i18n';
import { LanguageToggle } from '../components/LanguageToggle';
import { LoginModal, RegisterModal } from '../components/AuthModals';
import { PWAInstallButton } from '../components/PWAInstallButton';

export function LandingPage() {
  const { language, setPortal, setMerchantPage, setAdminPage } = useApp();
  const t = getText(language);

  const [loginOpen, setLoginOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [activePreviewZone, setActivePreviewZone] = useState<'verified' | 'review'>('verified');

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      {/* Top Navigation */}
      <header className="bg-surface-card border-b border-outline-variant sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <a href="#home" className="flex items-center gap-2.5 shrink-0">
            <div className="w-10 h-10 rounded bg-deep-navy text-on-deep-navy flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="font-title text-base font-semibold text-on-surface leading-tight whitespace-nowrap">
                {t.brandName}
              </span>
              <span className="text-xs font-medium text-text-secondary whitespace-nowrap">
                {t.brandSub}
              </span>
            </div>
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
            <a
              href="#home"
              className="text-sm font-semibold text-primary whitespace-nowrap shrink-0"
            >
              {t.nav.home}
            </a>
            <a
              href="#how-it-works"
              className="text-sm font-semibold text-text-secondary hover:text-on-surface transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.howItWorks}
            </a>
            <a
              href="#features"
              className="text-sm font-semibold text-text-secondary hover:text-on-surface transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.features}
            </a>
            <a
              href="#about"
              className="text-sm font-semibold text-text-secondary hover:text-on-surface transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.about}
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block">
              <LanguageToggle />
            </div>
            <button
              type="button"
              onClick={() => setLoginOpen(true)}
              className="inline-flex items-center justify-center px-4 py-2.5 rounded border border-outline-variant bg-surface-card text-on-surface text-sm font-semibold hover:bg-surface-secondary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.login}
            </button>
            <button
              type="button"
              onClick={() => setRegisterOpen(true)}
              className="inline-flex items-center justify-center px-4 py-2.5 rounded bg-primary text-on-primary text-sm font-semibold shadow-sm hover:bg-on-primary-container transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.registerMerchant}
            </button>
          </div>
        </div>
      </header>

      <main id="home" className="flex-1">
        {/* Hero Section */}
        <section className="bg-surface-card border-b border-outline-variant">
          <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 flex flex-col gap-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-primary-container text-on-primary-container w-fit">
                <Network className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold">{t.landing.badge}</span>
              </div>

              <h1 className="font-display text-3xl sm:text-[44px] sm:leading-[52px] tracking-tight font-bold text-deep-navy text-balance">
                {t.landing.heroTitle}
              </h1>

              <p className="text-base text-text-secondary leading-relaxed max-w-prose">
                {t.landing.heroBody}
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => setRegisterOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded bg-primary text-on-primary text-sm font-semibold shadow-sm hover:bg-on-primary-container transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t.landing.registerShop}
                </button>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded bg-surface-card text-on-surface border border-outline-variant text-sm font-semibold shadow-sm hover:bg-surface-secondary transition-colors whitespace-nowrap"
                >
                  {t.landing.exploreHow}
                </a>
                <PWAInstallButton />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-outline-variant">
                <div className="flex items-center gap-1.5 text-text-secondary text-sm">
                  <CheckCircle2 className="w-4 h-4 text-safe shrink-0" aria-hidden="true" />
                  <span>{t.landing.trustNoPin}</span>
                </div>
                <div className="flex items-center gap-1.5 text-text-secondary text-sm">
                  <Languages className="w-4 h-4 text-safe shrink-0" aria-hidden="true" />
                  <span>{t.landing.trustLang}</span>
                </div>
              </div>
            </div>

            {/* Hero Visual: Illustrative Merchant Dashboard & Neighbourhood Fraud Map */}
            <div className="lg:col-span-6">
              <div className="bg-surface border border-outline-variant rounded-lg p-4 shadow-md flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant">
                  <div className="flex items-center gap-2">
                    <MapIcon className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                    <span className="font-title text-base font-semibold text-on-surface">
                      {t.landing.previewTitle}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-safe-container text-on-safe-container text-xs font-semibold whitespace-nowrap">
                    {t.landing.illustrativeDemo}
                  </span>
                </div>

                <div className="bg-surface-card border border-outline-variant rounded-md p-4 flex flex-col justify-between gap-4">
                  <svg
                    viewBox="0 0 480 220"
                    className="w-full h-48 rounded bg-surface-secondary border border-outline-variant"
                    role="img"
                    aria-label="Illustrative neighbourhood fraud intelligence map"
                  >
                    <path
                      d="M0 60 H480 M0 130 H480 M120 0 V220 M260 0 V220 M380 0 V220"
                      stroke="#CBD5E1"
                      strokeWidth="1.5"
                      fill="none"
                    />
                    <path
                      d="M40 190 Q180 140 260 110 T460 40"
                      stroke="#94A3B8"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                      fill="none"
                    />
                    {/* Verified Hotspot */}
                    <g
                      className="cursor-pointer"
                      onClick={() => setActivePreviewZone('verified')}
                    >
                      <circle
                        cx="260"
                        cy="110"
                        r={activePreviewZone === 'verified' ? 62 : 56}
                        fill="#FFEDEA"
                        fillOpacity="0.75"
                        stroke="#DC2626"
                        strokeWidth={activePreviewZone === 'verified' ? 2.5 : 1.5}
                        strokeDasharray="5 3"
                      />
                      <circle cx="260" cy="110" r="8" fill="#DC2626" />
                    </g>
                    {/* Under Review Hotspot */}
                    <g
                      className="cursor-pointer"
                      onClick={() => setActivePreviewZone('review')}
                    >
                      <circle
                        cx="145"
                        cy="70"
                        r={activePreviewZone === 'review' ? 40 : 36}
                        fill="#FFEEDE"
                        fillOpacity="0.75"
                        stroke="#F59E0B"
                        strokeWidth={activePreviewZone === 'review' ? 2.5 : 1.5}
                      />
                      <circle cx="145" cy="70" r="7" fill="#F59E0B" />
                    </g>
                    <circle cx="360" cy="155" r="7" fill="#0EA5E9" />
                    <rect x="202" y="152" width="16" height="16" rx="4" fill="#2563EB" />
                  </svg>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPortal('merchant');
                        setMerchantPage('map');
                      }}
                      className={`text-left rounded p-2.5 border transition-colors flex items-start gap-2 cursor-pointer ${
                        activePreviewZone === 'verified'
                          ? 'bg-high-risk-container/40 border-high-risk/40'
                          : 'bg-surface-card border-outline-variant hover:bg-surface-secondary'
                      }`}
                    >
                      <ShieldAlert className="w-5 h-5 text-high-risk shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-on-surface">
                          Verified Incident · ~450 m
                        </p>
                        <p className="text-xs text-text-secondary">
                          Fake payment screenshot · 3 reports
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPortal('merchant');
                        setMerchantPage('map');
                      }}
                      className={`text-left rounded p-2.5 border transition-colors flex items-start gap-2 cursor-pointer ${
                        activePreviewZone === 'review'
                          ? 'bg-warning-container/40 border-warning/40'
                          : 'bg-surface-card border-outline-variant hover:bg-surface-secondary'
                      }`}
                    >
                      <Hourglass className="w-5 h-5 text-warning shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-on-surface">
                          Under Review · ~900 m
                        </p>
                        <p className="text-xs text-text-secondary">
                          Unconfirmed soundbox claim
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-6 py-12">
          <div className="max-w-2xl mb-8">
            <h2 className="font-headline text-3xl font-bold text-on-surface mb-2">
              {t.landing.howTitle}
            </h2>
            <p className="text-base text-text-secondary">{t.landing.howSub}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
            <article className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-2.5 h-full">
              <div className="w-11 h-11 rounded bg-high-risk-container text-on-high-risk-container flex items-center justify-center">
                <FilePlus2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-title text-base font-semibold text-on-surface">
                1. Report Suspicious Incidents
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Merchants log fake screenshots or unreceived payments in under 60 seconds using guided steps.
              </p>
            </article>

            <article className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-2.5 h-full">
              <div className="w-11 h-11 rounded bg-primary-container text-on-primary-container flex items-center justify-center">
                <LineChart className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-title text-base font-semibold text-on-surface">
                2. Analyse Fraud Patterns
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Proposed intelligence engines check duplicate evidence, scam techniques, and nearby timing clusters.
              </p>
            </article>

            <article className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-2.5 h-full">
              <div className="w-11 h-11 rounded bg-warning-container text-on-warning-container flex items-center justify-center">
                <BellRing className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-title text-base font-semibold text-on-surface">
                3. Alert Nearby Merchants
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Shops within the neighbourhood radius receive plain-language warnings with clear confidence status.
              </p>
            </article>

            <article className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-2.5 h-full">
              <div className="w-11 h-11 rounded bg-safe-container text-on-safe-container flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-title text-base font-semibold text-on-surface">
                4. Protect the Community
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Shared awareness stops repeat scam attempts across nearby tea stalls, grocers, and restaurants.
              </p>
            </article>
          </div>
        </section>

        {/* Key Features */}
        <section id="features" className="bg-surface-card border-y border-outline-variant">
          <div className="max-w-7xl mx-auto px-6 py-12">
            <div className="max-w-2xl mb-8">
              <h2 className="font-headline text-3xl font-bold text-on-surface mb-2">
                {t.landing.featuresTitle}
              </h2>
              <p className="text-base text-text-secondary">{t.landing.featuresSub}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              <article className="bg-surface border border-outline-variant rounded-md p-6 flex flex-col gap-2 h-full">
                <Megaphone className="w-6 h-6 text-primary" aria-hidden="true" />
                <h3 className="font-title text-base font-semibold text-on-surface">
                  Hyperlocal Fraud Alerts
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Receive radius-based alerts when multiple nearby merchants report similar payment scams.
                </p>
              </article>

              <article className="bg-surface border border-outline-variant rounded-md p-6 flex flex-col gap-2 h-full">
                <BrainCircuit className="w-6 h-6 text-primary" aria-hidden="true" />
                <h3 className="font-title text-base font-semibold text-on-surface">
                  AI-Powered Incident Analysis
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Decision-support tools assist reviewers in spotting repeated scam techniques and altered screenshots.
                </p>
              </article>

              <article className="bg-surface border border-outline-variant rounded-md p-6 flex flex-col gap-2 h-full">
                <Users className="w-6 h-6 text-primary" aria-hidden="true" />
                <h3 className="font-title text-base font-semibold text-on-surface">
                  Merchant Community Intelligence
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  View neighbourhood safety updates and common scam methods without revealing personal identities.
                </p>
              </article>

              <article className="bg-surface border border-outline-variant rounded-md p-6 flex flex-col gap-2 h-full">
                <MapPin className="w-6 h-6 text-primary" aria-hidden="true" />
                <h3 className="font-title text-base font-semibold text-on-surface">
                  Fraud Hotspot Map
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Explore approximate zone clusters for low-confidence, under-review, and verified incidents.
                </p>
              </article>

              <article className="bg-surface border border-outline-variant rounded-md p-6 flex flex-col gap-2 h-full">
                <ClipboardCheck className="w-6 h-6 text-primary" aria-hidden="true" />
                <h3 className="font-title text-base font-semibold text-on-surface">
                  Evidence-Based Reporting
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Attach non-sensitive screenshots and timestamps with clear reminders never to upload PINs or OTPs.
                </p>
              </article>

              <article className="bg-surface border border-outline-variant rounded-md p-6 flex flex-col gap-2 h-full">
                <ShieldEllipsis className="w-6 h-6 text-primary" aria-hidden="true" />
                <h3 className="font-title text-base font-semibold text-on-surface">
                  Trust and Verification Engine
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Separates initial reports from administrator-verified findings using independent supporting reports.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Illustrative Demo Statistics */}
        <section id="about" className="max-w-7xl mx-auto px-6 py-12">
          <div className="bg-deep-navy text-on-deep-navy rounded-lg p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-headline text-2xl font-semibold">
                  {t.landing.snapshotTitle}
                </h2>
                <p className="text-sm text-text-muted mt-1">{t.landing.snapshotSub}</p>
              </div>
              <span className="px-3 py-1 rounded bg-surface-card/10 text-xs font-semibold">
                {t.landing.snapshotBadge}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="border border-on-deep-navy/15 rounded-md p-4">
                <p className="font-headline text-3xl font-bold tabular-nums">1,240+</p>
                <p className="text-sm text-text-muted mt-1">
                  Participating Local Merchants (Demo)
                </p>
              </div>
              <div className="border border-on-deep-navy/15 rounded-md p-4">
                <p className="font-headline text-3xl font-bold tabular-nums">38</p>
                <p className="text-sm text-text-muted mt-1">
                  Active Neighbourhood Zones (Demo)
                </p>
              </div>
              <div className="border border-on-deep-navy/15 rounded-md p-4">
                <p className="font-headline text-3xl font-bold tabular-nums">&lt; 60s</p>
                <p className="text-sm text-text-muted mt-1">
                  Guided Incident Report Flow
                </p>
              </div>
              <div className="border border-on-deep-navy/15 rounded-md p-4">
                <p className="font-headline text-3xl font-bold tabular-nums">2</p>
                <p className="text-sm text-text-muted mt-1">
                  Supported Languages (EN &amp; தமிழ்)
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-surface-card border-t border-outline-variant">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-on-surface">{t.brandName}</span>
            <span className="text-sm text-text-secondary">
              · Collaborative Fraud Intelligence (Not a payment app)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-text-secondary">
            <button
              type="button"
              onClick={() => {
                setPortal('merchant');
                setMerchantPage('dashboard');
              }}
              className="hover:text-on-surface font-medium cursor-pointer"
            >
              Merchant Web
            </button>
            <button
              type="button"
              onClick={() => setPortal('mobile')}
              className="hover:text-on-surface font-medium cursor-pointer"
            >
              Mobile App (Android / iOS)
            </button>
            <button
              type="button"
              onClick={() => {
                setPortal('admin');
                setAdminPage('overview');
              }}
              className="hover:text-on-surface font-medium cursor-pointer"
            >
              Admin Overview
            </button>
            <a href="#about" className="hover:text-on-surface">
              Privacy &amp; Safety
            </a>
            <button
              type="button"
              onClick={() => {
                setPortal('merchant');
                setMerchantPage('support');
              }}
              className="hover:text-on-surface cursor-pointer"
            >
              Help &amp; Support
            </button>
          </div>
        </div>
      </footer>

      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
      <RegisterModal open={registerOpen} onClose={() => setRegisterOpen(false)} />
    </div>
  );
}
