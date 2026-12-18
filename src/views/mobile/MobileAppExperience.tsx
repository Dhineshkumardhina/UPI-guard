import { useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Award,
  Bell,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  CloudOff,
  FileDown,
  FileSpreadsheet,
  HelpCircle,
  History,
  Home,
  Languages,
  Lightbulb,
  Loader2,
  Lock,
  MapPin,
  PhoneCall,
  Radio,
  RotateCcw,
  ScanLine,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  ThumbsUp,
  Upload,
  User,
  Users,
  Volume2,
  Wifi,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ZONE_OPTIONS } from '../../data/seed';
import { getText, INCIDENT_TYPE_LABELS } from '../../i18n';
import {
  EvidenceAiAnalysis,
  IncidentType,
  Language,
  SirenPattern,
} from '../../types';
import {
  analyzeEvidenceImage,
  createSampleReceiptDataUrl,
  readAndCompressEvidenceImage,
} from '../../utils/evidence';
import { BankGatewayStatusWidget } from '../../components/BankGatewayStatusWidget';
import { CounterUtrPreCheckModal } from '../../components/CounterUtrPreCheckWidget';
import { EvidencePreviewPanel } from '../../components/EvidencePreviewPanel';
import { LanguageToggle } from '../../components/LanguageToggle';
import { MerchantTrustBadge } from '../../components/MerchantTrustBadge';
import { TrustCertificateModal } from '../../components/MerchantTrustCertificateWidget';
import { OfflineQueueBanner } from '../../components/OfflineQueueBanner';
import { PoliceReportExportModal } from '../../components/PoliceReportExportModal';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { SevereAlertBanner } from '../../components/SevereAlertBanner';
import { StatusBadge } from '../../components/StatusBadge';
import {
  buildDistrictRiskClusters,
  getRiskTierLabel,
} from '../../utils/districtHeatmap';
import { downloadVerifiedAuditCsv } from '../../utils/fraudAuditCsv';
import { computeMerchantTrust } from '../../utils/trustScore';

type MobileScreenId =
  | 'splash'
  | 'onboarding'
  | 'language'
  | 'login'
  | 'otp'
  | 'register'
  | 'location_setup'
  | 'home'
  | 'quick_report'
  | 'report_type'
  | 'report_desc'
  | 'report_evidence'
  | 'report_confirm'
  | 'alerts'
  | 'alert_details'
  | 'map'
  | 'history'
  | 'community'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'privacy'
  | 'support';

const SCREEN_GROUPS: {
  title: string;
  items: { id: MobileScreenId; label: string }[];
}[] = [
  {
    title: 'Onboarding & Auth',
    items: [
      { id: 'splash', label: '1. Splash Screen' },
      { id: 'onboarding', label: '2. Onboarding' },
      { id: 'language', label: '3. Language Selection' },
      { id: 'login', label: '4. Mobile Number Login' },
      { id: 'otp', label: '5. OTP Verification' },
      { id: 'register', label: '6. Merchant Registration' },
      { id: 'location_setup', label: '7. Shop Location Setup' },
    ],
  },
  {
    title: 'Core Merchant App',
    items: [
      { id: 'home', label: '8. Home Dashboard' },
      { id: 'alerts', label: '14. Nearby Alerts' },
      { id: 'alert_details', label: '15. Alert Details' },
      { id: 'map', label: '16. Fraud Intelligence Map' },
      { id: 'history', label: '17. Incident History' },
      { id: 'community', label: '18. Merchant Community' },
      { id: 'notifications', label: '19. Notifications' },
    ],
  },
  {
    title: 'Guided Quick Reporting',
    items: [
      { id: 'quick_report', label: '9. Quick Fraud Reporting' },
      { id: 'report_type', label: '10. Incident Type' },
      { id: 'report_desc', label: '11. Incident Description' },
      { id: 'report_evidence', label: '12. Evidence Upload' },
      { id: 'report_confirm', label: '13. Report Confirmation' },
    ],
  },
  {
    title: 'Profile & Safety',
    items: [
      { id: 'profile', label: '20. Merchant Profile' },
      { id: 'settings', label: '21. Settings' },
      { id: 'privacy', label: '22. Privacy & Security' },
      { id: 'support', label: '23. Help & Support' },
    ],
  },
];

export function MobileAppExperience() {
  const {
    language,
    setLanguage,
    setPortal,
    setMerchantPage,
    setAdminPage,
    merchantProfile,
    incidents,
    registeredMerchants,
    activeShopTrust,
    submitIncident,
    corroborateIncident,
    updateMerchantProfile,
    simulateNearbySevereIncident,
    testAudioAlert,
    pushToast,
    effectiveOnline,
    isBrowserOnline,
    simulatedOffline,
    setSimulatedOffline,
    offlineReportQueue,
  } = useApp();

  const [osMode, setOsMode] = useState<'android' | 'ios'>('android');
  const [screen, setScreen] = useState<MobileScreenId>('home');
  const [onboardIdx, setOnboardIdx] = useState(0);

  // Mobile auth/register scratch state
  const [mobilePhone, setMobilePhone] = useState('+91 98401 22419');
  const [otpDigits, setOtpDigits] = useState('482910');
  const [regShopName, setRegShopName] = useState('Sri Murugan Tea & Snacks');
  const [regZone, setRegZone] = useState(ZONE_OPTIONS[0].name);

  const t = getText(language);

  // Mobile quick report flow state
  const [reportType, setReportType] = useState<IncidentType>('fake_screenshot');
  const [reportAmount, setReportAmount] = useState('₹240');
  const [reportDesc, setReportDesc] = useState(
    'Customer showed fake payment confirmation screen and left.'
  );
  const [reportEvidence, setReportEvidence] = useState('');
  const [reportEvidenceUrl, setReportEvidenceUrl] = useState('');
  const [reportAiAnalysis, setReportAiAnalysis] = useState<
    EvidenceAiAnalysis | undefined
  >(undefined);
  const [reportAiLoading, setReportAiLoading] = useState(false);
  const [reportAiError, setReportAiError] = useState<string | null>(null);
  const [lastSubmittedId, setLastSubmittedId] = useState('UG-2026-4821');

  // Mobile map zoom & pan
  const [mobileMapMode, setMobileMapMode] = useState<'heatmap' | 'clusters'>('heatmap');
  const [mapZoom, setMapZoom] = useState(1);
  const [mapPan, setMapPan] = useState({ x: 0, y: 0 });
  const mapDragRef = useRef({ dragging: false, sx: 0, sy: 0, ox: 0, oy: 0 });

  // Selected alert detail
  const [activeAlertId, setActiveAlertId] = useState(incidents[0]?.id ?? 'UG-2026-4812');
  const [policeExportOpen, setPoliceExportOpen] = useState(false);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [preCheckOpen, setPreCheckOpen] = useState(false);
  const [lastSubmittedQueuedOffline, setLastSubmittedQueuedOffline] = useState(false);
  const activeAlert =
    incidents.find((i) => i.id === activeAlertId) ?? incidents[0];

  const nearbyAlerts = incidents.filter(
    (i) => i.distanceKm <= merchantProfile.alertRadiusKm && i.status !== 'flagged'
  );
  const myReports = incidents.filter((i) => i.reportedByShop);

  const mobileBodyRef = useRef<HTMLDivElement | null>(null);

  const showBottomBar = [
    'home',
    'alerts',
    'map',
    'quick_report',
    'profile',
    'history',
    'community',
  ].includes(screen);

  const isAuthOrOnboarding = [
    'splash',
    'onboarding',
    'language',
    'login',
    'otp',
    'register',
    'location_setup',
  ].includes(screen);

  const handleMobilePushSimulation = () => {
    if (isAuthOrOnboarding) {
      setScreen('home');
    }
    simulateNearbySevereIncident();
    mobileBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMobileSubmitReport = () => {
    const created = submitIncident({
      type: reportType,
      scamTechnique: reportAiAnalysis?.suggestedTechnique,
      date: '2026-12-17',
      time: '19:10',
      amount: reportAmount,
      description: reportDesc,
      zone: regZone,
      evidenceName: reportEvidence || undefined,
      evidenceDataUrl: reportEvidenceUrl || undefined,
      aiEvidenceAnalysis: reportAiAnalysis,
    });
    setLastSubmittedId(created.id);
    setLastSubmittedQueuedOffline(Boolean(created.queuedOffline));
    setReportEvidence('');
    setReportEvidenceUrl('');
    setReportAiAnalysis(undefined);
    setScreen('report_confirm');
  };

  const renderMobileScreen = () => {
    if (screen === 'splash') {
      return (
        <div className="flex-1 bg-deep-navy text-on-deep-navy flex flex-col items-center justify-between p-8 text-center">
          <div className="mt-16 flex flex-col items-center gap-4">
            <div className="w-20 h-20 rounded-2xl bg-primary text-on-primary flex items-center justify-center shadow-lg">
              <ShieldCheck className="w-10 h-10" />
            </div>
            <div>
              <h2 className="font-headline text-2xl font-bold">UPI Guard 2.0</h2>
              <p className="text-xs text-text-muted mt-1">
                Collaborative Hyperlocal Fraud Intelligence
              </p>
            </div>
          </div>

          <div className="w-full flex flex-col gap-3">
            <p className="text-xs text-text-muted">
              No bank login or UPI PIN required
            </p>
            <button
              type="button"
              onClick={() => setScreen('onboarding')}
              className="w-full min-h-[48px] rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      );
    }

    if (screen === 'onboarding') {
      const slides = [
        {
          title: 'Spot Fake UPI Screens Fast',
          body: 'Get plain-language alerts when nearby tea shops and grocers report edited confirmation screenshots.',
          icon: ShieldAlert,
        },
        {
          title: 'Report in Under 60 Seconds',
          body: 'Large guided buttons let you share suspicious incidents without confusing technical forms.',
          icon: AlertOctagon,
        },
        {
          title: 'Neighbourhood Privacy First',
          body: 'Only approximate ~300 m zones are shared. Customer details and exact shop addresses stay private.',
          icon: Lock,
        },
      ];
      const current = slides[onboardIdx];
      const Icon = current.icon;
      return (
        <div className="flex-1 bg-surface-card flex flex-col justify-between p-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setScreen('language')}
              className="text-xs font-semibold text-text-secondary cursor-pointer"
            >
              Skip
            </button>
          </div>

          <div className="flex flex-col items-center text-center gap-4 my-auto">
            <div className="w-20 h-20 rounded-2xl bg-primary-container text-on-primary-container flex items-center justify-center">
              <Icon className="w-10 h-10" />
            </div>
            <h2 className="font-headline text-xl font-bold text-on-surface">
              {current.title}
            </h2>
            <p className="text-sm text-text-secondary leading-relaxed">
              {current.body}
            </p>
            <div className="flex items-center gap-1.5 pt-2">
              {slides.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-2 rounded-full transition-all ${
                    idx === onboardIdx ? 'w-6 bg-primary' : 'w-2 bg-outline'
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onboardIdx < 2) setOnboardIdx(onboardIdx + 1);
              else setScreen('language');
            }}
            className="w-full min-h-[48px] rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            {onboardIdx < 2 ? 'Next' : 'Choose Language'}
          </button>
        </div>
      );
    }

    if (screen === 'language') {
      return (
        <div className="flex-1 bg-surface-card flex flex-col justify-between p-6">
          <div className="flex flex-col gap-2 mt-4">
            <Languages className="w-8 h-8 text-primary" />
            <h2 className="font-headline text-xl font-bold text-on-surface">
              Select Language / மொழியைத் தேர்ந்தெடுக்கவும்
            </h2>
            <p className="text-sm text-text-secondary">
              You can switch languages anytime from the top bar.
            </p>
          </div>

          <div className="flex flex-col gap-3 my-auto">
            {(['en', 'ta'] as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`w-full min-h-[60px] p-4 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                  language === lang
                    ? 'border-2 border-primary bg-primary-container/30'
                    : 'border-outline-variant'
                }`}
              >
                <div>
                  <p className="font-title text-base font-semibold text-on-surface">
                    {lang === 'en' ? 'English' : 'தமிழ் (Tamil)'}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {lang === 'en'
                      ? 'Simple everyday English'
                      : 'எளிய தமிழ் வழிகாட்டி'}
                  </p>
                </div>
                {language === lang && (
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                )}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setScreen('login')}
            className="w-full min-h-[48px] rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            Continue
          </button>
        </div>
      );
    }

    if (screen === 'login') {
      return (
        <div className="flex-1 bg-surface-card flex flex-col justify-between p-6">
          <div className="flex flex-col gap-4 mt-4">
            <div className="w-11 h-11 rounded-lg bg-deep-navy text-on-deep-navy flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-headline text-xl font-bold text-on-surface">
                Mobile Number Login
              </h2>
              <p className="text-sm text-text-secondary mt-1">
                Enter your mobile number to receive a one-time verification code.
              </p>
            </div>
            <label className="flex flex-col gap-1.5 mt-2">
              <span className="text-xs font-semibold text-on-surface">
                Mobile Number
              </span>
              <input
                type="tel"
                value={mobilePhone}
                onChange={(e) => setMobilePhone(e.target.value)}
                className="min-h-[48px] px-3.5 rounded-lg border border-outline text-base text-on-surface"
              />
            </label>
            <button
              type="button"
              onClick={() => setScreen('register')}
              className="text-left text-xs font-semibold text-primary cursor-pointer"
            >
              New shop owner? Register here
            </button>
          </div>

          <button
            type="button"
            onClick={() => setScreen('otp')}
            className="w-full min-h-[48px] rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            Send OTP
          </button>
        </div>
      );
    }

    if (screen === 'otp') {
      return (
        <div className="flex-1 bg-surface-card flex flex-col justify-between p-6">
          <div className="flex flex-col gap-4 mt-4">
            <button
              type="button"
              onClick={() => setScreen('login')}
              className="w-9 h-9 rounded-lg border border-outline-variant flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="font-headline text-xl font-bold text-on-surface">
                OTP Verification
              </h2>
              <p className="text-sm text-text-secondary mt-1">
                Demo code sent to {mobilePhone}
              </p>
            </div>
            <input
              type="text"
              maxLength={6}
              value={otpDigits}
              onChange={(e) => setOtpDigits(e.target.value)}
              className="min-h-[52px] px-4 rounded-lg border border-outline font-mono text-lg tracking-[0.4em] text-center text-on-surface"
            />
            <button
              type="button"
              onClick={() =>
                pushToast({
                  title: 'Demo OTP resent',
                  variant: 'info',
                })
              }
              className="text-xs font-semibold text-primary text-center cursor-pointer"
            >
              Resend OTP
            </button>
          </div>

          <button
            type="button"
            onClick={() => setScreen('home')}
            className="w-full min-h-[48px] rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            Verify &amp; Continue
          </button>
        </div>
      );
    }

    if (screen === 'register') {
      return (
        <div className="flex-1 bg-surface-card flex flex-col justify-between p-6">
          <div className="flex flex-col gap-3 mt-2">
            <button
              type="button"
              onClick={() => setScreen('login')}
              className="w-9 h-9 rounded-lg border border-outline-variant flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h2 className="font-headline text-xl font-bold text-on-surface">
              Merchant Registration
            </h2>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-on-surface">Shop Name</span>
              <input
                type="text"
                value={regShopName}
                onChange={(e) => setRegShopName(e.target.value)}
                className="min-h-[44px] px-3 rounded-lg border border-outline text-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-on-surface">Category</span>
              <select className="min-h-[44px] px-3 rounded-lg border border-outline text-sm bg-surface-card">
                <option>Tea Shop &amp; Bakery</option>
                <option>Grocery Store</option>
                <option>Street Vendor</option>
                <option>Restaurant</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setScreen('location_setup')}
            className="w-full min-h-[48px] rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            Set Shop Location
          </button>
        </div>
      );
    }

    if (screen === 'location_setup') {
      return (
        <div className="flex-1 bg-surface-card flex flex-col justify-between p-6">
          <div className="flex flex-col gap-3">
            <h2 className="font-headline text-xl font-bold text-on-surface">
              Shop Location Setup
            </h2>
            <p className="text-xs text-text-secondary">
              Only your approximate neighbourhood zone is used for nearby fraud alerts.
            </p>
            <select
              value={regZone}
              onChange={(e) => setRegZone(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-outline text-sm bg-surface-card"
            >
              {ZONE_OPTIONS.map((z) => (
                <option key={z.name} value={z.name}>
                  {z.name}
                </option>
              ))}
            </select>
            <svg
              viewBox="0 0 300 180"
              className="w-full h-44 rounded-lg bg-surface-secondary border border-outline-variant"
            >
              <path
                d="M0 50 H300 M0 120 H300 M90 0 V180 M210 0 V180"
                stroke="#CBD5E1"
                strokeWidth="1.5"
                fill="none"
              />
              <circle
                cx="150"
                cy="90"
                r="50"
                fill="#2563EB"
                fillOpacity="0.14"
                stroke="#2563EB"
                strokeDasharray="4 4"
              />
              <rect x="142" y="82" width="16" height="16" rx="4" fill="#2563EB" />
            </svg>
          </div>

          <button
            type="button"
            onClick={() => {
              pushToast({
                title: 'Shop zone saved',
                description: regZone,
                variant: 'success',
              });
              setScreen('home');
            }}
            className="w-full min-h-[48px] rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            Confirm &amp; Enter Dashboard
          </button>
        </div>
      );
    }

    if (screen === 'home') {
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col gap-3.5 overflow-y-auto">
          <section className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-headline text-xl font-bold text-on-surface">
                  {language === 'ta'
                    ? `வணக்கம், ${merchantProfile.ownerName}!`
                    : `Vanakkam, ${merchantProfile.ownerName}!`}
                </h2>
                <p className="text-xs text-text-secondary">{merchantProfile.shopName}</p>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-warning-container text-on-warning-container text-[11px] font-semibold shrink-0">
                <AlertTriangle className="w-3 h-3" />
                <span>{t.dashboard.elevatedRisk}</span>
              </span>
            </div>
            <p className="text-xs text-text-secondary">
              {language === 'ta'
                ? `${merchantProfile.alertRadiusKm} கி.மீ சுற்றளவில் ${nearbyAlerts.length} எச்சரிக்கைகள். பொருளை வழங்கும் முன் வங்கி SMS சரிபார்க்கவும்.`
                : `${nearbyAlerts.length} active alerts within ${merchantProfile.alertRadiusKm} km. Check your bank app or soundbox before handing over items.`}
            </p>
          </section>

          <button
            type="button"
            onClick={() => setScreen('quick_report')}
            className="w-full min-h-[54px] px-4 py-3 rounded-xl bg-high-risk text-on-high-risk shadow-sm flex items-center justify-center gap-2 font-title text-sm font-semibold cursor-pointer"
          >
            <AlertOctagon className="w-5 h-5" />
            <span>{t.dashboard.mobileReportCta}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPreCheckOpen(true)}
              className="w-full py-2 px-2.5 rounded-xl border border-primary/40 bg-primary-container/50 text-on-primary-container text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ScanLine className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.counterPreCheck.ctaOpen}</span>
            </button>
            <button
              type="button"
              onClick={simulateNearbySevereIncident}
              className="w-full py-2 px-2.5 rounded-xl border border-high-risk/40 bg-high-risk-container/40 text-on-high-risk-container text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.audioAlerts.simulateBtn}</span>
            </button>
          </div>

          <section className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setScreen('alerts')}
              className="bg-surface-card border border-outline-variant rounded-xl p-3.5 text-left cursor-pointer"
            >
              <p className="text-xs font-semibold text-text-secondary">
                {t.dashboard.nearbyAlerts}
              </p>
              <p className="font-headline text-2xl font-bold text-high-risk tabular-nums mt-0.5">
                {nearbyAlerts.length}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setScreen('history')}
              className="bg-surface-card border border-outline-variant rounded-xl p-3.5 text-left cursor-pointer"
            >
              <p className="text-xs font-semibold text-text-secondary">
                {t.dashboard.incidentsReported}
              </p>
              <p className="font-headline text-2xl font-bold text-primary tabular-nums mt-0.5">
                {myReports.length}
              </p>
            </button>
          </section>

          <BankGatewayStatusWidget
            language={language}
            compact
            onReportFakeCredit={() => setScreen('quick_report')}
          />

          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-sm font-semibold text-on-surface">
                {t.dashboard.nearbyFraudAlerts}
              </h3>
              <button
                type="button"
                onClick={() => setScreen('alerts')}
                className="text-xs font-semibold text-primary cursor-pointer"
              >
                {t.dashboard.viewAll}
              </button>
            </div>

            {nearbyAlerts.slice(0, 2).map((inc) => (
              <button
                key={inc.id}
                type="button"
                onClick={() => {
                  setActiveAlertId(inc.id);
                  setScreen('alert_details');
                }}
                className="bg-surface-card border border-outline-variant rounded-xl p-3.5 text-left flex flex-col gap-1 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <StatusBadge status={inc.status} language={language} compact />
                  <span className="font-mono text-[11px] text-text-secondary tabular-nums">
                    {inc.timeAgoLabel}
                  </span>
                </div>
                <p className="font-title text-sm font-semibold text-on-surface mt-0.5">
                  {INCIDENT_TYPE_LABELS[inc.type][language]}
                </p>
                <p className="text-xs text-text-secondary">
                  {inc.zone} · {inc.distanceLabel} · {inc.reportsCount}{' '}
                  {language === 'ta' ? 'புகார்கள்' : 'reports'}
                </p>
              </button>
            ))}
          </section>

          <div className="bg-info-container border border-info/30 rounded-xl p-3.5 flex items-start gap-2">
            <Lightbulb className="w-4 h-4 text-on-info-container shrink-0 mt-0.5" />
            <p className="text-xs text-on-info-container">{t.dashboard.safetyTip}</p>
          </div>
        </div>
      );
    }

    if (screen === 'quick_report') {
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <h2 className="font-headline text-xl font-bold text-on-surface">
              Quick Fraud Reporting
            </h2>
            <p className="text-xs text-text-secondary">
              3 fast taps to alert nearby shops. Submitting starts a review—never uploads bank credentials.
            </p>
            <div className="bg-high-risk-container text-on-high-risk-container rounded-xl p-3 text-xs font-semibold flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Never share UPI PINs, OTPs, or bank passwords.</span>
            </div>
            <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex flex-col gap-2 text-xs text-text-secondary">
              <p className="font-semibold text-on-surface">Guided Steps:</p>
              <p>1. Choose what happened</p>
              <p>2. Add short description &amp; amount</p>
              <p>3. Optional cropped screenshot</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setScreen('report_type')}
            className="w-full min-h-[52px] rounded-xl bg-high-risk text-on-high-risk text-sm font-semibold cursor-pointer"
          >
            Start Quick Report
          </button>
        </div>
      );
    }

    if (screen === 'report_type') {
      const types: IncidentType[] = [
        'fake_screenshot',
        'not_received',
        'suspicious_behaviour',
        'fake_confirmation',
        'other_suspicious',
      ];
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col justify-between gap-3 overflow-y-auto">
          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-semibold text-primary">Step 1 of 3</span>
            <h2 className="font-headline text-lg font-bold text-on-surface">
              What happened?
            </h2>
            {types.map((tKey) => (
              <button
                key={tKey}
                type="button"
                onClick={() => setReportType(tKey)}
                className={`p-3.5 rounded-xl border text-left cursor-pointer ${
                  reportType === tKey
                    ? 'border-2 border-primary bg-primary-container/30'
                    : 'bg-surface-card border-outline-variant'
                }`}
              >
                <p className="text-sm font-semibold text-on-surface">
                  {INCIDENT_TYPE_LABELS[tKey][language]}
                </p>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setScreen('report_desc')}
            className="w-full min-h-[48px] rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            Next: Description
          </button>
        </div>
      );
    }

    if (screen === 'report_desc') {
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-3">
            <span className="text-xs font-semibold text-primary">Step 2 of 3</span>
            <h2 className="font-headline text-lg font-bold text-on-surface">
              Incident Description
            </h2>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-on-surface">
                Amount (Optional)
              </span>
              <input
                type="text"
                value={reportAmount}
                onChange={(e) => setReportAmount(e.target.value)}
                className="min-h-[44px] px-3 rounded-lg border border-outline bg-surface-card text-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-on-surface">
                What happened?
              </span>
              <textarea
                rows={4}
                value={reportDesc}
                onChange={(e) => setReportDesc(e.target.value)}
                className="p-3 rounded-lg border border-outline bg-surface-card text-sm"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => setScreen('report_evidence')}
            className="w-full min-h-[48px] rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            Next: Evidence Upload
          </button>
        </div>
      );
    }

    if (screen === 'report_evidence') {
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col justify-between gap-3 overflow-y-auto">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-primary">
                {language === 'ta' ? 'படி 3 / 3' : 'Step 3 of 3'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setReportEvidence('sample_edited_upi_receipt.png');
                  setReportEvidenceUrl(createSampleReceiptDataUrl('edited_success'));
                  setReportAiAnalysis(undefined);
                  setReportAiError(null);
                }}
                className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                {t.report.loadSampleBtn}
              </button>
            </div>
            <h2 className="font-headline text-lg font-bold text-on-surface">
              {language === 'ta' ? 'ஆதாரப் பதிவேற்றம் (விருப்பம்)' : 'Evidence Upload (Optional)'}
            </h2>

            {!reportEvidenceUrl ? (
              <label className="border-2 border-dashed border-outline rounded-xl p-5 flex flex-col items-center gap-2 text-center bg-surface-card cursor-pointer">
                <Upload className="w-7 h-7 text-primary" />
                <span className="text-xs font-semibold text-on-surface">
                  {reportEvidence || t.report.uploadLabel}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setReportEvidence(f.name);
                    setReportAiAnalysis(undefined);
                    setReportAiError(null);
                    try {
                      const compressed = await readAndCompressEvidenceImage(f);
                      setReportEvidenceUrl(compressed);
                    } catch (err: unknown) {
                      setReportAiError(
                        err instanceof Error ? err.message : 'Preview unavailable'
                      );
                    }
                  }}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="bg-surface-card border border-outline-variant rounded-xl p-3 flex flex-col gap-2.5">
                <img
                  src={reportEvidenceUrl}
                  alt={reportEvidence || 'Mobile receipt preview'}
                  className="w-full h-36 object-contain rounded bg-surface border border-outline-variant"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-text-secondary truncate">
                    {reportEvidence}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReportEvidence('');
                      setReportEvidenceUrl('');
                      setReportAiAnalysis(undefined);
                      setReportAiError(null);
                    }}
                    className="text-[11px] font-semibold text-high-risk cursor-pointer shrink-0"
                  >
                    {t.report.removeEvidence}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={reportAiLoading}
                  onClick={async () => {
                    setReportAiLoading(true);
                    setReportAiError(null);
                    try {
                      const res = await analyzeEvidenceImage({
                        imageDataUrl: reportEvidenceUrl,
                        notes: reportDesc,
                        amount: reportAmount,
                      });
                      setReportAiAnalysis(res);
                    } catch (err: unknown) {
                      setReportAiError(
                        err instanceof Error ? err.message : 'AI check failed'
                      );
                    } finally {
                      setReportAiLoading(false);
                    }
                  }}
                  className="w-full min-h-[38px] rounded-lg bg-primary text-on-primary text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {reportAiLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {reportAiLoading ? t.report.analyzingBtn : t.report.analyzeBtn}
                  </span>
                </button>

                {reportAiError && (
                  <p className="text-[11px] text-on-warning-container bg-warning-container p-2 rounded">
                    {reportAiError}
                  </p>
                )}

                {reportAiAnalysis && (
                  <div className="rounded-lg bg-primary-container/25 border border-primary/20 p-2.5 flex flex-col gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-primary">
                      <BrainCircuit className="w-3.5 h-3.5" />
                      {reportAiAnalysis.confidenceLevel} · {reportAiAnalysis.suggestedTechnique}
                    </span>
                    <p className="text-on-surface leading-relaxed">
                      {language === 'ta' && reportAiAnalysis.summaryTa
                        ? reportAiAnalysis.summaryTa
                        : reportAiAnalysis.summary}
                    </p>
                  </div>
                )}
              </div>
            )}

            <p className="text-xs text-high-risk font-medium">
              {t.report.safetyBody}
            </p>
          </div>
          <button
            type="button"
            onClick={handleMobileSubmitReport}
            className="w-full min-h-[50px] rounded-xl bg-high-risk text-on-high-risk text-sm font-semibold cursor-pointer"
          >
            {t.report.submitReport}
          </button>
        </div>
      );
    }

    if (screen === 'report_confirm') {
      return (
        <div className="flex-1 bg-surface-card p-6 flex flex-col items-center justify-center text-center gap-4">
          <div
            className={`w-16 h-16 rounded-full flex items-center justify-center ${
              lastSubmittedQueuedOffline
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-safe-container text-on-safe-container'
            }`}
          >
            {lastSubmittedQueuedOffline ? (
              <CloudOff className="w-8 h-8" />
            ) : (
              <CheckCircle2 className="w-8 h-8" />
            )}
          </div>
          <span className="font-mono text-xs font-semibold text-primary bg-primary-container px-2.5 py-1 rounded">
            {lastSubmittedId}
          </span>
          <h2 className="font-headline text-xl font-bold text-on-surface">
            {lastSubmittedQueuedOffline
              ? language === 'ta'
                ? 'ஆஃப்லைன் வரிசையில் புகார் சேமிக்கப்பட்டது'
                : 'Saved in Offline Report Queue'
              : language === 'ta'
              ? 'உங்கள் புகார் மதிப்பாய்விற்காக சமர்ப்பிக்கப்பட்டது.'
              : 'Your incident report has been submitted for review.'}
          </h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            {lastSubmittedQueuedOffline
              ? t.pwaOffline.offlineBannerNotice
              : language === 'ta'
              ? 'புகார் அளிப்பது குற்றத்தைத் தானாக உறுதிப்படுத்தாது. மதிப்பாய்வாளர்கள் சரிபார்க்கும் வரை அருகிலுள்ள கடைகள் பாதுகாக்கப்படும்.'
              : 'Submitting a report does not automatically verify criminal activity. Nearby shops stay protected while reviewers check corroborating reports.'}
          </p>
          {lastSubmittedQueuedOffline && simulatedOffline && isBrowserOnline && (
            <button
              type="button"
              onClick={() => setSimulatedOffline(false)}
              className="w-full min-h-[44px] rounded-xl bg-deep-navy text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Wifi className="w-4 h-4" />
              <span>{t.pwaOffline.goOnlineBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setScreen('home')}
            className="w-full min-h-[48px] rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer mt-1"
          >
            {language === 'ta' ? 'முகப்பிற்குத் திரும்பு' : 'Back to Home'}
          </button>
        </div>
      );
    }

    if (screen === 'alerts') {
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col gap-3 overflow-y-auto">
          <h2 className="font-headline text-lg font-bold text-on-surface">
            {t.nav.nearbyAlerts} ({nearbyAlerts.length})
          </h2>
          {nearbyAlerts.map((inc) => (
            <button
              key={inc.id}
              type="button"
              onClick={() => {
                setActiveAlertId(inc.id);
                setScreen('alert_details');
              }}
              className="bg-surface-card border border-outline-variant rounded-xl p-3.5 text-left flex flex-col gap-1.5 cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <StatusBadge status={inc.status} language={language} compact />
                <span className="text-[11px] font-mono text-text-secondary">
                  {inc.timeAgoLabel}
                </span>
              </div>
              <p className="text-sm font-semibold text-on-surface">
                {INCIDENT_TYPE_LABELS[inc.type][language]}
              </p>
              <p className="text-xs text-text-secondary">
                {inc.zone} · {inc.distanceLabel} · {inc.reportsCount}{' '}
                {language === 'ta' ? 'புகார்கள்' : 'reports'}
              </p>
            </button>
          ))}
        </div>
      );
    }

    if (screen === 'alert_details' && activeAlert) {
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col justify-between gap-4 overflow-y-auto">
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => setScreen('alerts')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{language === 'ta' ? 'எச்சரிக்கைகளுக்குத் திரும்பு' : 'Back to Alerts'}</span>
            </button>

            <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-primary">
                  {activeAlert.id}
                </span>
                <StatusBadge status={activeAlert.status} language={language} compact />
              </div>
              <h2 className="font-headline text-lg font-bold text-on-surface">
                {INCIDENT_TYPE_LABELS[activeAlert.type][language]}
              </h2>
              <p className="text-xs text-text-secondary">
                {activeAlert.zone} · {activeAlert.distanceLabel} ·{' '}
                {activeAlert.reportsCount} {t.merchantSecondary.reportsSuffix}
              </p>
              <p className="text-sm text-on-surface leading-relaxed pt-2 border-t border-outline-variant">
                {activeAlert.description}
              </p>
            </div>

            <EvidencePreviewPanel
              title={activeAlert.title}
              amount={activeAlert.amount}
              evidenceName={activeAlert.evidenceName}
              evidenceDataUrl={activeAlert.evidenceDataUrl}
              aiAnalysis={activeAlert.aiEvidenceAnalysis}
              language={language}
              notes={activeAlert.description}
            />
          </div>

          <div className="flex flex-col gap-2 shrink-0">
            {activeAlert.status === 'verified' && (
              <button
                type="button"
                onClick={() => setPoliceExportOpen(true)}
                className="w-full min-h-[44px] rounded-xl bg-deep-navy text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>{t.policeExport.btnExportSingle}</span>
              </button>
            )}
            <button
              type="button"
              disabled={activeAlert.corroboratedByShop}
              onClick={() => corroborateIncident(activeAlert.id)}
              className={`w-full min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                activeAlert.corroboratedByShop
                  ? 'bg-safe-container text-on-safe-container'
                  : 'bg-primary text-on-primary'
              }`}
            >
              <ThumbsUp className="w-4 h-4" />
              <span>
                {activeAlert.corroboratedByShop
                  ? t.merchantSecondary.corroborated
                  : t.merchantSecondary.sawThisToo}
              </span>
            </button>
          </div>
        </div>
      );
    }

    if (screen === 'map') {
      const mvw = 360 / mapZoom;
      const mvh = 220 / mapZoom;
      const mvx = 180 - mvw / 2 - mapPan.x / mapZoom;
      const mvy = 110 - mvh / 2 - mapPan.y / mapZoom;
      const mobileClusters = buildDistrictRiskClusters(
        incidents,
        merchantProfile.alertRadiusKm
      );

      return (
        <div className="flex-1 bg-surface p-4 flex flex-col gap-3 overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-lg font-bold text-on-surface">
                {t.map.title}
              </h2>
              <p className="text-xs text-text-secondary">{t.map.privacyNote}</p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={t.map.zoomIn}
                onClick={() => setMapZoom((z) => Math.min(2.2, Number((z + 0.3).toFixed(2))))}
                className="w-7 h-7 rounded border border-outline-variant bg-surface-card flex items-center justify-center cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={t.map.zoomOut}
                onClick={() => setMapZoom((z) => Math.max(0.8, Number((z - 0.3).toFixed(2))))}
                className="w-7 h-7 rounded border border-outline-variant bg-surface-card flex items-center justify-center cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={t.map.resetView}
                onClick={() => {
                  setMapZoom(1);
                  setMapPan({ x: 0, y: 0 });
                }}
                className="w-7 h-7 rounded border border-outline-variant bg-surface-card flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-surface-secondary border border-outline-variant">
            <button
              type="button"
              onClick={() => setMobileMapMode('heatmap')}
              className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                mobileMapMode === 'heatmap'
                  ? 'bg-surface-card text-on-surface shadow-sm'
                  : 'text-text-secondary'
              }`}
            >
              {t.map.heatmapView}
            </button>
            <button
              type="button"
              onClick={() => setMobileMapMode('clusters')}
              className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                mobileMapMode === 'clusters'
                  ? 'bg-surface-card text-on-surface shadow-sm'
                  : 'text-text-secondary'
              }`}
            >
              {t.map.mapView}
            </button>
          </div>

          <svg
            viewBox={`${mvx} ${mvy} ${mvw} ${mvh}`}
            onPointerDown={(e) => {
              mapDragRef.current = {
                dragging: true,
                sx: e.clientX,
                sy: e.clientY,
                ox: mapPan.x,
                oy: mapPan.y,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!mapDragRef.current.dragging) return;
              setMapPan({
                x: Math.max(-100, Math.min(100, mapDragRef.current.ox + (e.clientX - mapDragRef.current.sx))),
                y: Math.max(-70, Math.min(70, mapDragRef.current.oy + (e.clientY - mapDragRef.current.sy))),
              });
            }}
            onPointerUp={(e) => {
              mapDragRef.current.dragging = false;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            className="w-full h-52 rounded-xl bg-surface-secondary border border-outline-variant touch-none cursor-grab active:cursor-grabbing"
          >
            <defs>
              <radialGradient id="mob-heat-critical" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#DC2626" stopOpacity="0.65" />
                <stop offset="50%" stopColor="#F59E0B" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="mob-heat-elevated" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="mob-heat-moderate" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path
              d="M-80 60 H440 M-80 130 H440 M90 -40 V260 M200 -40 V260 M290 -40 V260"
              stroke="#CBD5E1"
              strokeWidth="1.5"
              fill="none"
            />
            {mobileMapMode === 'heatmap' ? (
              mobileClusters.map((c) => {
                const grad =
                  c.riskTier === 'critical'
                    ? 'mob-heat-critical'
                    : c.riskTier === 'elevated'
                      ? 'mob-heat-elevated'
                      : 'mob-heat-moderate';
                const dot =
                  c.riskTier === 'critical'
                    ? '#DC2626'
                    : c.riskTier === 'elevated'
                      ? '#F59E0B'
                      : '#0EA5E9';
                return (
                  <g key={c.id}>
                    <circle
                      cx={c.mobileX}
                      cy={c.mobileY}
                      r={24 + c.heatIntensity * 0.35}
                      fill={`url(#${grad})`}
                    />
                    <circle cx={c.mobileX} cy={c.mobileY} r="9" fill={dot} />
                    <text
                      x={c.mobileX}
                      y={c.mobileY + 3}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontWeight="700"
                      fill="#FFFFFF"
                    >
                      {c.heatIntensity}
                    </text>
                  </g>
                );
              })
            ) : (
              <>
                <circle cx="215" cy="95" r="34" fill="#FFEDEA" stroke="#DC2626" strokeWidth="1.5" />
                <circle cx="120" cy="140" r="24" fill="#FFEEDE" stroke="#F59E0B" strokeWidth="1.5" />
                <circle cx="215" cy="95" r="6" fill="#DC2626" />
                <circle cx="120" cy="140" r="6" fill="#F59E0B" />
              </>
            )}
            <circle
              cx="180"
              cy="110"
              r="82"
              fill="none"
              stroke="#2563EB"
              strokeWidth="1.5"
              strokeDasharray="5 3"
            />
            <rect x="172" y="102" width="16" height="16" rx="4" fill="#2563EB" />
          </svg>

          {mobileMapMode === 'heatmap'
            ? mobileClusters.slice(0, 3).map((cluster) => (
                <div
                  key={cluster.id}
                  className="bg-surface-card border border-outline-variant rounded-xl p-3 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-on-surface">
                      {language === 'ta' ? cluster.districtTa : cluster.districtEn}
                    </p>
                    <span className="font-mono text-xs font-bold text-high-risk tabular-nums">
                      {cluster.heatIntensity}/100
                    </span>
                  </div>
                  <p className="text-[11px] text-text-secondary">
                    {getRiskTierLabel(cluster.riskTier, language)} · {cluster.corroborationsTotal}{' '}
                    {t.map.corroborationsLabel}
                  </p>
                </div>
              ))
            : nearbyAlerts.slice(0, 3).map((inc) => (
                <div
                  key={inc.id}
                  onClick={() => {
                    setActiveAlertId(inc.id);
                    setScreen('alert_details');
                  }}
                  className="bg-surface-card border border-outline-variant rounded-xl p-3 flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-on-surface">{inc.zone}</p>
                    <p className="text-[11px] text-text-secondary">{inc.distanceLabel}</p>
                  </div>
                  <StatusBadge status={inc.status} language={language} compact />
                </div>
              ))}
        </div>
      );
    }

    if (screen === 'history') {
      const verifiedMobileLogs = incidents.filter((i) => i.status === 'verified');
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col gap-3 overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-lg font-bold text-on-surface">
              {t.merchantSecondary.historyTitle}
            </h2>
            <button
              type="button"
              disabled={verifiedMobileLogs.length === 0}
              onClick={() => {
                const { fileName, rowCount } = downloadVerifiedAuditCsv({
                  incidents: verifiedMobileLogs,
                  merchantProfile,
                  language,
                });
                pushToast({
                  title:
                    language === 'ta'
                      ? 'CSV பதிவிறக்கப்பட்டது'
                      : 'Verified audit CSV exported',
                  description: `${fileName} (${rowCount})`,
                  variant: 'success',
                });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-deep-navy text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>
                {t.merchantSecondary.exportCsvVerifiedBtn} ({verifiedMobileLogs.length})
              </span>
            </button>
          </div>
          {myReports.map((inc) => (
            <div
              key={inc.id}
              onClick={() => {
                setActiveAlertId(inc.id);
                setScreen('alert_details');
              }}
              className="bg-surface-card border border-outline-variant rounded-xl p-3.5 flex flex-col gap-1 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-primary">
                  {inc.id}
                </span>
                <StatusBadge status={inc.status} language={language} compact />
              </div>
              <p className="text-sm font-semibold text-on-surface">{inc.title}</p>
              <p className="text-xs text-text-secondary">
                {inc.date} · {inc.amount}
              </p>
            </div>
          ))}
        </div>
      );
    }

    if (screen === 'community') {
      const ranked = [...registeredMerchants]
        .map((m) => ({ merchant: m, metrics: computeMerchantTrust(m) }))
        .sort((a, b) => b.metrics.rewardPoints - a.metrics.rewardPoints);

      return (
        <div className="flex-1 bg-surface p-4 flex flex-col gap-3 overflow-y-auto">
          <h2 className="font-headline text-lg font-bold text-on-surface">
            {t.nav.community}
          </h2>
          <div className="bg-surface-card border border-outline-variant rounded-xl p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-text-secondary">
                {t.leaderboard.levelLabel} {activeShopTrust.level}
              </p>
              <span className="font-mono text-xs font-bold text-primary tabular-nums">
                {activeShopTrust.rewardPoints.toLocaleString()} {t.leaderboard.pointsUnit}
              </span>
            </div>
            <MerchantTrustBadge
              badge={activeShopTrust.badge}
              score={activeShopTrust.score}
              language={language}
              compact
            />
            <div className="w-full h-2 rounded-full bg-surface-secondary overflow-hidden">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${activeShopTrust.levelProgressPercent}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs pt-1">
              <div className="bg-surface-secondary rounded p-2">
                <p className="text-[11px] text-text-secondary">
                  {t.trustBadges.accuracyLabel}
                </p>
                <p className="font-bold text-safe tabular-nums">
                  {activeShopTrust.accuracyPercent}%
                </p>
              </div>
              <div className="bg-surface-secondary rounded p-2">
                <p className="text-[11px] text-text-secondary">
                  {t.trustBadges.responseLabel}
                </p>
                <p className="font-bold text-on-surface tabular-nums">
                  {activeShopTrust.avgResponseMinutes} {t.trustBadges.minsUnit}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-surface-card border border-outline-variant rounded-xl p-3.5 flex flex-col gap-2">
            <p className="text-xs font-semibold text-on-surface">
              {t.leaderboard.topPodiumTitle}
            </p>
            {ranked.slice(0, 5).map(({ merchant: m, metrics }, idx) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 py-1.5 border-b border-outline-variant last:border-none"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-on-surface truncate">
                    #{idx + 1} {m.shopName}
                  </p>
                  <p className="text-[11px] text-text-secondary tabular-nums">
                    {metrics.rewardPoints.toLocaleString()} {t.leaderboard.pointsUnit} ·{' '}
                    {metrics.accuracyPercent}%
                  </p>
                </div>
                <MerchantTrustBadge
                  badge={metrics.badge}
                  score={metrics.score}
                  language={language}
                  compact
                />
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (screen === 'notifications') {
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col gap-3 overflow-y-auto">
          <h2 className="font-headline text-lg font-bold text-on-surface">
            Notifications
          </h2>
          {incidents.slice(0, 4).map((inc) => (
            <div
              key={inc.id}
              onClick={() => {
                setActiveAlertId(inc.id);
                setScreen('alert_details');
              }}
              className="bg-surface-card border border-outline-variant rounded-xl p-3.5 cursor-pointer"
            >
              <p className="text-xs font-semibold text-on-surface">{inc.title}</p>
              <p className="text-xs text-text-secondary mt-0.5">
                {inc.zone} · {inc.timeAgoLabel}
              </p>
            </div>
          ))}
        </div>
      );
    }

    if (screen === 'profile') {
      const menuLinks: {
        id: MobileScreenId;
        label: string;
        icon: React.ComponentType<{ className?: string }>;
      }[] = [
        { id: 'history', label: 'Incident History', icon: History },
        { id: 'community', label: 'Merchant Community', icon: Users },
        { id: 'settings', label: 'Settings & Language', icon: Settings },
        { id: 'privacy', label: 'Privacy & Security', icon: Lock },
        { id: 'support', label: 'Help & Support (1930)', icon: HelpCircle },
      ];
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col gap-3 overflow-y-auto">
          <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex flex-col gap-2.5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-bold shrink-0">
                {merchantProfile.initials}
              </div>
              <div className="min-w-0">
                <p className="font-title text-base font-semibold text-on-surface truncate">
                  {merchantProfile.shopName}
                </p>
                <p className="text-xs text-text-secondary">
                  {merchantProfile.zone} · {merchantProfile.city}
                </p>
              </div>
            </div>
            <MerchantTrustBadge
              badge={activeShopTrust.badge}
              score={activeShopTrust.score}
              language={language}
              compact
            />
            <button
              type="button"
              onClick={() => setCertModalOpen(true)}
              className="w-full py-2 px-3 rounded-lg bg-deep-navy text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer mt-0.5"
            >
              <Award className="w-3.5 h-3.5" />
              <span>{t.trustCertificate.ctaOpenModal}</span>
            </button>
          </div>

          <div className="bg-surface-card border border-outline-variant rounded-xl divide-y divide-outline-variant">
            {menuLinks.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setScreen(m.id)}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-semibold text-on-surface">
                    <Icon className="w-4 h-4 text-primary" />
                    <span>{m.label}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-text-muted" />
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (screen === 'settings') {
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col gap-3 overflow-y-auto">
          <button
            type="button"
            onClick={() => setScreen('profile')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{language === 'ta' ? 'சுயவிவரத்திற்குத் திரும்பு' : 'Back to Profile'}</span>
          </button>
          <h2 className="font-headline text-lg font-bold text-on-surface">
            {t.nav.settings}
          </h2>
          <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex items-center justify-between">
            <span className="text-sm font-semibold text-on-surface">
              {t.merchantSecondary.languageSetting}
            </span>
            <LanguageToggle compact />
          </div>
          <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-on-surface">
                {t.audioAlerts.sirenLabel}
              </span>
            </div>
            <select
              value={merchantProfile.sirenPattern ?? 'urgent_siren'}
              onChange={(e) =>
                updateMerchantProfile({
                  sirenPattern: e.target.value as SirenPattern,
                })
              }
              className="min-h-10 px-2.5 py-1.5 rounded-lg border border-outline bg-surface text-xs text-on-surface"
            >
              <option value="urgent_siren">{t.audioAlerts.sirenUrgent}</option>
              <option value="counter_chime">{t.audioAlerts.sirenChime}</option>
              <option value="pulse_beacon">{t.audioAlerts.sirenBeacon}</option>
            </select>
            <label className="flex items-center justify-between text-xs text-on-surface cursor-pointer pt-1">
              <span>{t.audioAlerts.soundboxOn}</span>
              <input
                type="checkbox"
                checked={merchantProfile.soundboxEnabled}
                onChange={(e) =>
                  updateMerchantProfile({ soundboxEnabled: e.target.checked })
                }
                className="rounded text-primary"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-on-surface cursor-pointer">
              <span>{language === 'ta' ? 'குரல் அறிவிப்பு (Speech)' : 'Voice Speech Synthesis'}</span>
              <input
                type="checkbox"
                checked={merchantProfile.voiceAlertsEnabled ?? true}
                onChange={(e) =>
                  updateMerchantProfile({ voiceAlertsEnabled: e.target.checked })
                }
                className="rounded text-primary"
              />
            </label>
            <button
              type="button"
              onClick={testAudioAlert}
              className="w-full py-2 px-3 rounded-lg bg-primary text-on-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{t.audioAlerts.testAudioBtn}</span>
            </button>
          </div>
          <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex items-center justify-between">
            <span className="text-sm font-semibold text-on-surface">
              {t.merchantSecondary.radiusSetting}
            </span>
            <span className="text-xs font-semibold text-primary">
              {merchantProfile.alertRadiusKm} {language === 'ta' ? 'கி.மீ' : 'km'}
            </span>
          </div>
          <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-on-surface">
                {t.pwaOffline.queuedBannerTitle}
              </span>
              <span className="text-[11px] font-mono text-text-secondary tabular-nums">
                {offlineReportQueue.length} queued
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              className={`w-full py-2 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                !effectiveOnline
                  ? 'border-warning/50 bg-warning-container text-on-warning-container'
                  : 'border-outline-variant bg-surface text-on-surface'
              }`}
            >
              {!effectiveOnline ? (
                <CloudOff className="w-3.5 h-3.5" />
              ) : (
                <Wifi className="w-3.5 h-3.5 text-safe" />
              )}
              <span>
                {!effectiveOnline ? t.pwaOffline.goOnlineBtn : t.pwaOffline.simulateOfflineBtn}
              </span>
            </button>
            <PWAInstallButton />
          </div>
        </div>
      );
    }

    if (screen === 'privacy') {
      return (
        <div className="flex-1 bg-surface p-4 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setScreen('profile')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Profile</span>
          </button>
          <h2 className="font-headline text-lg font-bold text-on-surface">
            Privacy &amp; Security
          </h2>
          <div className="bg-surface-card border border-outline-variant rounded-xl p-4 text-xs text-text-secondary leading-relaxed">
            UPI Guard 2.0 generalizes shop coordinates to ~300 m zones and never requests UPI PINs, OTPs, or banking passwords.
          </div>
        </div>
      );
    }

    return (
      <div className="flex-1 bg-surface p-4 flex flex-col gap-3">
        <button
          type="button"
          onClick={() => setScreen('profile')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Profile</span>
        </button>
        <h2 className="font-headline text-lg font-bold text-on-surface">
          Help &amp; Support
        </h2>
        <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex items-center gap-3">
          <PhoneCall className="w-5 h-5 text-high-risk" />
          <div>
            <p className="text-xs text-text-secondary">National Cyber Crime Helpline</p>
            <p className="font-headline text-xl font-bold text-on-surface tabular-nums">
              1930
            </p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      {/* Studio Workspace Top Header */}
      <header className="bg-surface-card border-b border-outline-variant px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-deep-navy text-on-deep-navy flex items-center justify-center">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-title text-base font-semibold text-on-surface">
              UPI Guard 2.0 — Merchant Mobile App
            </h1>
            <p className="text-xs text-text-secondary">
              Interactive 23-screen Android &amp; iOS experience
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton compact />

          <button
            type="button"
            onClick={() => setSimulatedOffline(!simulatedOffline)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer whitespace-nowrap ${
              !effectiveOnline
                ? 'border-warning/50 bg-warning-container text-on-warning-container'
                : 'border-outline-variant bg-surface-card text-on-surface hover:bg-surface-secondary'
            }`}
          >
            {!effectiveOnline ? (
              <CloudOff className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Wifi className="w-3.5 h-3.5 text-safe shrink-0" />
            )}
            <span>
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
            onClick={handleMobilePushSimulation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-high-risk/40 bg-high-risk-container/60 text-on-high-risk-container hover:bg-high-risk-container text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5 text-high-risk shrink-0" />
            <span>{t.audioAlerts.simulatePushBtn}</span>
          </button>

          {/* Android / iOS Switcher */}
          <div className="inline-flex rounded border border-outline-variant bg-surface-secondary p-0.5">
            <button
              type="button"
              onClick={() => setOsMode('android')}
              className={`px-3 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                osMode === 'android'
                  ? 'bg-surface-card text-on-surface shadow-sm'
                  : 'text-text-secondary'
              }`}
            >
              Android
            </button>
            <button
              type="button"
              onClick={() => setOsMode('ios')}
              className={`px-3 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                osMode === 'ios'
                  ? 'bg-surface-card text-on-surface shadow-sm'
                  : 'text-text-secondary'
              }`}
            >
              iOS
            </button>
          </div>

          <LanguageToggle compact />

          <button
            type="button"
            onClick={() => {
              setPortal('merchant');
              setMerchantPage('dashboard');
            }}
            className="px-3 py-1.5 rounded border border-outline-variant bg-surface-card text-xs font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer"
          >
            Merchant Web
          </button>
          <button
            type="button"
            onClick={() => {
              setPortal('admin');
              setAdminPage('overview');
            }}
            className="px-3 py-1.5 rounded bg-deep-navy text-on-deep-navy text-xs font-semibold cursor-pointer"
          >
            Admin Portal
          </button>
        </div>
      </header>

      {/* Main 1440px Grid: 23-Screen Flow Directory + Interactive Mobile Viewport */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Screen Flow Directory */}
        <aside className="lg:col-span-5 bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-title text-base font-semibold text-on-surface">
              Complete Mobile App Screens (23 Screens)
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Click any screen below or navigate directly inside the live mobile device frame.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {SCREEN_GROUPS.map((group) => (
              <div key={group.title} className="flex flex-col gap-1.5">
                <h3 className="text-xs font-semibold text-text-secondary pb-1 border-b border-outline-variant">
                  {group.title}
                </h3>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setScreen(item.id)}
                    className={`text-left px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                      screen === item.id
                        ? 'bg-primary text-on-primary font-semibold'
                        : 'text-on-surface hover:bg-surface-secondary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </aside>

        {/* Right: Interactive Mobile Phone Viewport */}
        <section className="lg:col-span-7 flex flex-col items-center justify-center">
          <div className="w-full max-w-[390px] h-[740px] bg-surface-card border-[8px] border-deep-navy rounded-[36px] shadow-xl overflow-hidden flex flex-col">
            {/* Native OS Status Bar */}
            <div className="bg-deep-navy text-on-deep-navy px-5 py-1.5 flex items-center justify-between text-[11px] font-medium shrink-0">
              <span className="tabular-nums">19:14</span>
              {osMode === 'ios' && (
                <span className="w-20 h-3.5 bg-black rounded-full inline-block" />
              )}
              <span>{osMode === 'ios' ? '5G · 94%' : 'VoLTE · 94%'}</span>
            </div>

            {/* Mobile App Header for logged-in main tabs */}
            {showBottomBar && (
              <div className="bg-surface-card border-b border-outline-variant px-4 py-2.5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded bg-deep-navy text-on-deep-navy flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-title text-sm font-semibold text-on-surface leading-tight">
                      UPI Guard
                    </p>
                    <p className="text-[11px] text-text-secondary">
                      {merchantProfile.zone} · {merchantProfile.city}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScreen('notifications')}
                  aria-label="Mobile notifications"
                  className="relative w-9 h-9 rounded border border-outline-variant flex items-center justify-center cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  <span className="w-2 h-2 rounded-full bg-high-risk absolute top-1.5 right-1.5" />
                </button>
              </div>
            )}

            {/* Dynamic Mobile Screen Body */}
            <div ref={mobileBodyRef} className="flex-1 flex flex-col overflow-y-auto">
              {!isAuthOrOnboarding && <OfflineQueueBanner compact />}
              {!isAuthOrOnboarding && (
                <SevereAlertBanner
                  compact
                  onInspect={(id) => {
                    setActiveAlertId(id);
                    setScreen('alert_details');
                  }}
                />
              )}
              {renderMobileScreen()}
            </div>

            {/* Mobile Bottom Navigation Bar */}
            {showBottomBar && (
              <nav
                aria-label="Mobile App Navigation"
                className="bg-surface-card border-t border-outline-variant px-2 py-1.5 grid grid-cols-5 items-center shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setScreen('home')}
                  className={`flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
                    screen === 'home' ? 'text-primary' : 'text-text-secondary'
                  }`}
                >
                  <Home className="w-5 h-5" />
                  <span className="text-[10px] font-semibold">
                    {t.nav.mobileTabs.home}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('alerts')}
                  className={`flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
                    screen === 'alerts' ? 'text-primary' : 'text-text-secondary'
                  }`}
                >
                  <Bell className="w-5 h-5" />
                  <span className="text-[10px] font-semibold">
                    {t.nav.mobileTabs.alerts}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('quick_report')}
                  className="flex flex-col items-center gap-0.5 -mt-4 cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-full bg-high-risk text-on-high-risk shadow-md flex items-center justify-center">
                    <AlertOctagon className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-semibold text-high-risk">
                    {t.nav.mobileTabs.report}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('map')}
                  className={`flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
                    screen === 'map' ? 'text-primary' : 'text-text-secondary'
                  }`}
                >
                  <MapPin className="w-5 h-5" />
                  <span className="text-[10px] font-semibold">
                    {t.nav.mobileTabs.map}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('profile')}
                  className={`flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
                    screen === 'profile' ? 'text-primary' : 'text-text-secondary'
                  }`}
                >
                  <User className="w-5 h-5" />
                  <span className="text-[10px] font-semibold">
                    {t.nav.mobileTabs.profile}
                  </span>
                </button>
              </nav>
            )}

            {/* Home Gesture Bar */}
            <div className="bg-surface-card py-1.5 flex justify-center shrink-0">
              <span className="w-28 h-1 rounded-full bg-outline" />
            </div>
          </div>
        </section>
      </div>

      <PoliceReportExportModal
        open={policeExportOpen}
        incidents={activeAlert ? [activeAlert] : []}
        mode="merchant"
        onClose={() => setPoliceExportOpen(false)}
      />

      <TrustCertificateModal
        open={certModalOpen}
        onClose={() => setCertModalOpen(false)}
      />

      <CounterUtrPreCheckModal
        open={preCheckOpen}
        onClose={() => setPreCheckOpen(false)}
        targetPortal="mobile"
        onMobileEscalate={(prefill) => {
          if (prefill.type) setReportType(prefill.type);
          if (prefill.amount) setReportAmount(prefill.amount);
          if (prefill.description) setReportDesc(prefill.description);
          setReportEvidence(prefill.evidenceName || '');
          setReportEvidenceUrl(prefill.evidenceDataUrl || '');
          setReportAiAnalysis(prefill.aiEvidenceAnalysis);
          setScreen(prefill.evidenceDataUrl ? 'report_evidence' : 'report_desc');
        }}
      />
    </div>
  );
}
