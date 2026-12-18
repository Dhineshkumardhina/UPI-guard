import { Link } from 'react-router-dom';
import {
  Activity,
  BellRing,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Languages,
  MapPin,
  Megaphone,
  Network,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { DEV_CLUSTERS_FIXTURE } from '@/data/fixtures';
import { MapCanvas } from '@/components/ui/MapCanvas';

export function LandingPage() {
  const { language, setLanguage } = useAuth();

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      {/* Top Navigation (Stitch parity) */}
      <header className="bg-surface-card border-b border-outline-variant sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-deep-navy text-on-deep-navy flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-semibold text-on-surface leading-tight">
                UPI Guard 2.0
              </span>
              <span className="text-xs font-medium text-text-secondary">
                Merchant Protection Network
              </span>
            </div>
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
            <a href="#home" className="text-sm font-semibold text-primary">
              Home
            </a>
            <a
              href="#how-it-works"
              className="text-sm font-semibold text-text-secondary hover:text-on-surface"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="text-sm font-semibold text-text-secondary hover:text-on-surface"
            >
              Features
            </a>
            <a
              href="#about"
              className="text-sm font-semibold text-text-secondary hover:text-on-surface"
            >
              About
            </a>
            <Link
              to="/admin/login"
              className="text-sm font-semibold text-text-secondary hover:text-on-surface"
            >
              Admin Portal
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:inline-flex items-center rounded-lg border border-outline-variant bg-surface-secondary p-0.5">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 rounded text-xs font-semibold ${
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
                className={`px-2.5 py-1 rounded text-xs font-semibold ${
                  language === 'ta'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-secondary hover:text-on-surface'
                }`}
              >
                தமிழ்
              </button>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-card text-sm font-semibold text-on-surface hover:bg-surface-secondary transition-colors"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold shadow-sm hover:bg-on-primary-container transition-colors"
            >
              Register as Merchant
            </Link>
          </div>
        </div>
      </header>

      <main id="home" className="flex-1">
        {/* Hero Section */}
        <section className="bg-surface-card border-b border-outline-variant">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 flex flex-col gap-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-container text-on-primary-container w-fit">
                <Network className="w-4 h-4" aria-hidden="true" />
                <span className="text-xs font-semibold">
                  Collaborative Hyperlocal Fraud Intelligence
                </span>
              </div>

              <h1 className="text-3xl sm:text-[44px] sm:leading-[52px] font-bold tracking-tight text-deep-navy text-balance">
                One Community. Stronger Protection Against UPI Fraud.
              </h1>

              <p className="text-base text-text-secondary max-w-prose">
                Stay alert. Share intelligence. Protect your neighbourhood business from fake
                payment scams. Built for tea shops, grocery stores, street vendors, and local
                restaurants across India.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-lg bg-primary text-on-primary text-sm font-semibold shadow-sm hover:bg-on-primary-container transition-colors"
                >
                  Register Your Shop
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-lg bg-surface-card text-on-surface border border-outline-variant text-sm font-semibold shadow-sm hover:bg-surface-secondary transition-colors"
                >
                  Explore How It Works
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-outline-variant text-sm text-text-secondary">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-safe" aria-hidden="true" />
                  <span>No bank login or UPI PIN required</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Languages className="w-4 h-4 text-safe" aria-hidden="true" />
                  <span>Simple English &amp; தமிழ் support</span>
                </div>
              </div>
            </div>

            {/* Hero Visual */}
            <div className="lg:col-span-6">
              <div className="bg-surface border border-outline-variant rounded-2xl p-4 shadow-md flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-primary" aria-hidden="true" />
                    <span className="text-base font-semibold text-on-surface">
                      Neighbourhood Intelligence Preview
                    </span>
                  </div>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-safe-container text-on-safe-container text-xs font-semibold">
                    Dev Fixture Preview
                  </span>
                </div>

                <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex flex-col gap-4">
                  <MapCanvas clusters={DEV_CLUSTERS_FIXTURE} compact />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="bg-surface-card border border-outline-variant rounded-lg p-2.5 flex items-start gap-2.5">
                      <ShieldAlert className="w-5 h-5 text-high-risk shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-semibold text-on-surface">
                          Verified Incident · ~450 m
                        </p>
                        <p className="text-xs text-text-secondary">
                          Fake payment screenshot · 3 reports
                        </p>
                      </div>
                    </div>
                    <div className="bg-surface-card border border-outline-variant rounded-lg p-2.5 flex items-start gap-2.5">
                      <Clock className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-semibold text-on-surface">
                          Under Review · ~900 m
                        </p>
                        <p className="text-xs text-text-secondary">Unconfirmed soundbox claim</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold text-on-surface mb-2">
              How UPI Guard 2.0 Works
            </h2>
            <p className="text-base text-text-secondary">
              Four simple steps turn one merchant&apos;s suspicious encounter into verified
              neighbourhood protection.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
            {[
              {
                icon: ShieldAlert,
                tone: 'bg-high-risk-container text-on-high-risk-container',
                title: '1. Report Suspicious Incidents',
                body: 'Merchants log fake screenshots or unreceived payments in under 60 seconds using guided steps.',
              },
              {
                icon: Activity,
                tone: 'bg-primary-container text-on-primary-container',
                title: '2. Analyse Fraud Patterns',
                body: 'Intelligence engines check duplicate evidence, scam techniques, and nearby timing clusters.',
              },
              {
                icon: BellRing,
                tone: 'bg-warning-container text-on-warning-container',
                title: '3. Alert Nearby Merchants',
                body: 'Shops within the neighbourhood radius receive plain-language warnings with clear confidence status.',
              },
              {
                icon: ShieldCheck,
                tone: 'bg-safe-container text-on-safe-container',
                title: '4. Protect the Community',
                body: 'Shared awareness stops repeat scam attempts across nearby tea stalls, grocers, and restaurants.',
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <article
                  key={step.title}
                  className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-2.5 h-full"
                >
                  <div
                    className={`w-11 h-11 rounded-lg flex items-center justify-center ${step.tone}`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-on-surface">{step.title}</h3>
                  <p className="text-sm text-text-secondary">{step.body}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Key Features */}
        <section id="features" className="bg-surface-card border-y border-outline-variant">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
            <div className="max-w-2xl mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-on-surface mb-2">
                Built for Real-World Merchant Safety
              </h2>
              <p className="text-base text-text-secondary">
                Every capability is designed to protect shopkeepers without exposing private
                customer or merchant data.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {[
                {
                  icon: Megaphone,
                  title: 'Hyperlocal Fraud Alerts',
                  body: 'Receive radius-based alerts when multiple nearby merchants report similar payment scams.',
                },
                {
                  icon: Brain,
                  title: 'AI-Powered Incident Analysis',
                  body: 'Decision-support tools assist reviewers in spotting repeated scam techniques and altered screenshots.',
                },
                {
                  icon: Users,
                  title: 'Merchant Community Intelligence',
                  body: 'View neighbourhood safety updates and common scam methods without revealing personal identities.',
                },
                {
                  icon: MapPin,
                  title: 'Fraud Hotspot Map',
                  body: 'Explore approximate zone clusters for low-confidence, under-review, and verified incidents.',
                },
                {
                  icon: ClipboardCheck,
                  title: 'Evidence-Based Reporting',
                  body: 'Attach non-sensitive screenshots and timestamps with clear reminders never to upload PINs or OTPs.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Trust and Verification Engine',
                  body: 'Separates initial reports from administrator-verified findings using independent supporting reports.',
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <article
                    key={feat.title}
                    className="bg-surface border border-outline-variant rounded-xl p-6 flex flex-col gap-2.5 h-full"
                  >
                    <Icon className="w-6 h-6 text-primary" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-on-surface">{feat.title}</h3>
                    <p className="text-sm text-text-secondary">{feat.body}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Community Snapshot (Dark Navy Banner) */}
        <section id="about" className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="bg-deep-navy text-on-deep-navy rounded-2xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-semibold">Community Network Snapshot</h2>
                <p className="text-sm text-text-muted">
                  Development fixture figures representing a regional neighbourhood pilot.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-white/10 text-xs font-semibold">
                Dev Fixture Data
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { value: '1,240+', label: 'Participating Local Merchants (Fixture)' },
                { value: '38', label: 'Active Neighbourhood Zones (Fixture)' },
                { value: '< 60s', label: 'Guided Incident Report Flow' },
                { value: '2', label: 'Supported Languages (EN & தமிழ்)' },
              ].map((stat) => (
                <div key={stat.label} className="border border-white/15 rounded-xl p-4">
                  <p className="text-3xl font-bold tabular-nums">{stat.value}</p>
                  <p className="text-sm text-text-muted mt-1">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-surface-card border-t border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" aria-hidden="true" />
            <span className="text-sm font-semibold text-on-surface">UPI Guard 2.0</span>
            <span className="text-sm text-text-secondary">
              · Collaborative Fraud Intelligence (Not a payment app)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-text-secondary">
            <Link to="/login" className="hover:text-on-surface">
              Merchant Login
            </Link>
            <Link to="/admin/login" className="hover:text-on-surface">
              Admin Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
