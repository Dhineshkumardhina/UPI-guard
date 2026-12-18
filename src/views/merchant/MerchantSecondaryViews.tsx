import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Lock,
  LogOut,
  Megaphone,
  PhoneCall,
  ShieldCheck,
  Store,
  ThumbsUp,
  Users,
  Volume2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getText, INCIDENT_TYPE_LABELS, STATUS_LABELS } from '../../i18n';
import {
  FraudIncident,
  IncidentType,
  Language,
  SirenPattern,
  VerificationStatus,
} from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { CommunityLeaderboard } from '../../components/CommunityLeaderboard';
import { MerchantTrustBadge } from '../../components/MerchantTrustBadge';
import { MerchantTrustCertificateWidget } from '../../components/MerchantTrustCertificateWidget';
import { PoliceReportExportModal } from '../../components/PoliceReportExportModal';
import { downloadVerifiedAuditCsv, parseInrAmount } from '../../utils/fraudAuditCsv';

export function NearbyAlertsView() {
  const {
    language,
    incidents,
    searchQuery,
    setSelectedIncidentId,
    corroborateIncident,
    simulateNearbySevereIncident,
  } = useApp();
  const t = getText(language);
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');
  const [distanceFilter, setDistanceFilter] = useState<number>(5);
  const [dateFilter, setDateFilter] = useState<number>(720);
  const [typeFilter, setTypeFilter] = useState<'all' | IncidentType>('all');

  const filtered = incidents.filter((inc) => {
    if (inc.status === 'flagged' || inc.status === 'unsubstantiated') return false;
    if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
    if (inc.distanceKm > distanceFilter) return false;
    if (inc.ageHours > dateFilter) return false;
    if (typeFilter !== 'all' && inc.type !== typeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        inc.title.toLowerCase().includes(q) ||
        inc.zone.toLowerCase().includes(q) ||
        inc.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="p-4 sm:p-6 max-w-6xl w-full mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
            {t.merchantSecondary.alertsTitle}
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            {t.merchantSecondary.alertsSub}
          </p>
        </div>

        <button
          type="button"
          onClick={simulateNearbySevereIncident}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-high-risk text-on-high-risk text-xs font-semibold hover:bg-on-high-risk-container cursor-pointer shrink-0"
        >
          <Volume2 className="w-4 h-4" />
          <span>{t.audioAlerts.simulateBtn}</span>
        </button>
      </div>

      {/* Filters */}
      <section className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by distance"
          value={distanceFilter}
          onChange={(e) => setDistanceFilter(Number(e.target.value))}
          className="min-h-10 rounded border border-outline bg-surface-card text-xs font-semibold text-on-surface px-3 py-1.5"
        >
          <option value={1}>
            {language === 'ta' ? '1 கி.மீ சுற்றளவில்' : 'Within 1 km'}
          </option>
          <option value={2}>
            {language === 'ta' ? '2 கி.மீ சுற்றளவில்' : 'Within 2 km'}
          </option>
          <option value={5}>
            {language === 'ta' ? '5 கி.மீ சுற்றளவில்' : 'Within 5 km'}
          </option>
        </select>

        <select
          aria-label="Filter by date"
          value={dateFilter}
          onChange={(e) => setDateFilter(Number(e.target.value))}
          className="min-h-10 rounded border border-outline bg-surface-card text-xs font-semibold text-on-surface px-3 py-1.5"
        >
          <option value={24}>
            {language === 'ta' ? 'கடந்த 24 மணி நேரம்' : 'Last 24 Hours'}
          </option>
          <option value={168}>
            {language === 'ta' ? 'கடந்த 7 நாட்கள்' : 'Last 7 Days'}
          </option>
          <option value={720}>
            {language === 'ta' ? 'கடந்த 30 நாட்கள்' : 'Last 30 Days'}
          </option>
        </select>

        <select
          aria-label="Filter by incident type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | IncidentType)}
          className="min-h-10 rounded border border-outline bg-surface-card text-xs font-semibold text-on-surface px-3 py-1.5"
        >
          <option value="all">{t.map.allTypes}</option>
          <option value="fake_screenshot">
            {INCIDENT_TYPE_LABELS.fake_screenshot[language]}
          </option>
          <option value="not_received">
            {INCIDENT_TYPE_LABELS.not_received[language]}
          </option>
          <option value="suspicious_behaviour">
            {INCIDENT_TYPE_LABELS.suspicious_behaviour[language]}
          </option>
          <option value="fake_confirmation">
            {INCIDENT_TYPE_LABELS.fake_confirmation[language]}
          </option>
          <option value="other_suspicious">
            {INCIDENT_TYPE_LABELS.other_suspicious[language]}
          </option>
        </select>

        <select
          aria-label="Filter by confidence level"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | VerificationStatus)
          }
          className="min-h-10 rounded border border-outline bg-surface-card text-xs font-semibold text-on-surface px-3 py-1.5"
        >
          <option value="all">{t.merchantSecondary.allStatuses}</option>
          <option value="verified">{STATUS_LABELS.verified[language]}</option>
          <option value="elevated_risk">{STATUS_LABELS.elevated_risk[language]}</option>
          <option value="under_review">{STATUS_LABELS.under_review[language]}</option>
          <option value="low_confidence">{STATUS_LABELS.low_confidence[language]}</option>
        </select>
      </section>

      <div className="grid grid-cols-1 gap-4">
        {filtered.length === 0 ? (
          <div className="bg-surface-card border border-outline-variant rounded-md p-8 text-center text-sm text-text-secondary">
            {t.map.noMatches}
          </div>
        ) : (
          filtered.map((inc) => (
            <article
              key={inc.id}
              className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">
                      {inc.id}
                    </span>
                    <h2 className="font-title text-base font-semibold text-on-surface">
                      {language === 'ta'
                        ? INCIDENT_TYPE_LABELS[inc.type].ta
                        : inc.title}
                    </h2>
                  </div>
                  <p className="text-sm text-text-secondary mt-0.5">
                    {inc.zone} · {inc.distanceLabel} · {inc.timeAgoLabel} ·{' '}
                    <span className="tabular-nums">
                      {inc.reportsCount} {t.merchantSecondary.reportsSuffix}
                    </span>
                  </p>
                </div>
                <StatusBadge status={inc.status} language={language} />
              </div>

              <p className="text-sm text-on-surface-secondary leading-relaxed">
                {inc.description}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => setSelectedIncidentId(inc.id)}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  {t.merchantSecondary.viewDetails}
                </button>
                <button
                  type="button"
                  disabled={inc.corroboratedByShop}
                  onClick={() => corroborateIncident(inc.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                    inc.corroboratedByShop
                      ? 'bg-safe-container text-on-safe-container cursor-default'
                      : 'border border-outline-variant bg-surface text-on-surface hover:bg-surface-secondary'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>
                    {inc.corroboratedByShop
                      ? t.merchantSecondary.corroborated
                      : t.merchantSecondary.sawThisToo}
                  </span>
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}

export function IncidentHistoryView() {
  const {
    incidents,
    merchantProfile,
    language,
    setMerchantPage,
    setSelectedIncidentId,
    pushToast,
  } = useApp();
  const t = getText(language);
  const myReports = incidents.filter((i) => i.reportedByShop);
  const verifiedLogs = incidents.filter((i) => i.status === 'verified');
  const [viewTab, setViewTab] = useState<'shop' | 'verified'>('shop');
  const [exportIncident, setExportIncident] = useState<FraudIncident | null>(null);

  const visibleRows = viewTab === 'verified' ? verifiedLogs : myReports;
  const verifiedTotalInr = verifiedLogs.reduce(
    (sum, inc) => sum + parseInrAmount(inc.amount),
    0
  );

  const handleExportCsv = (scope: 'verified' | 'shop') => {
    const target = scope === 'verified' ? verifiedLogs : myReports;
    if (target.length === 0) {
      pushToast({
        title:
          language === 'ta'
            ? 'ஏற்றுமதி செய்ய பதிவுகள் இல்லை'
            : 'No records available to export',
        description: t.merchantSecondary.noVerifiedLogs,
        variant: 'warning',
      });
      return;
    }

    const { fileName, rowCount, totalInr } = downloadVerifiedAuditCsv({
      incidents: target,
      merchantProfile,
      language,
      scopeTag: scope === 'verified' ? 'verified_fraud_audit' : 'shop_incident_ledger',
    });

    pushToast({
      title:
        language === 'ta'
          ? 'தணிக்கை CSV அட்டவணை பதிவிறக்கப்பட்டது'
          : 'Financial audit CSV exported',
      description: `${fileName} · ${rowCount} ${
        language === 'ta' ? 'பதிவுகள்' : 'records'
      } · ₹${totalInr.toLocaleString('en-IN')}`,
      variant: 'success',
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl w-full mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
            {t.merchantSecondary.historyTitle}
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            {t.merchantSecondary.historySub}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={verifiedLogs.length === 0}
            onClick={() => handleExportCsv('verified')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded border border-deep-navy bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>
              {t.merchantSecondary.exportCsvVerifiedBtn} ({verifiedLogs.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMerchantPage('report')}
            className="px-4 py-2.5 rounded bg-high-risk text-on-high-risk text-xs font-semibold hover:bg-on-high-risk-container cursor-pointer whitespace-nowrap"
          >
            {t.merchantSecondary.submitNew}
          </button>
        </div>
      </div>

      {/* Audit Summary & Scope Tabs */}
      <section className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-outline-variant bg-surface-secondary p-1 self-start">
          <button
            type="button"
            onClick={() => setViewTab('shop')}
            className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewTab === 'shop'
                ? 'bg-surface-card text-on-surface shadow-sm'
                : 'text-text-secondary hover:text-on-surface'
            }`}
          >
            {t.merchantSecondary.tabShopReports}{' '}
            <span className="font-mono tabular-nums">({myReports.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewTab('verified')}
            className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewTab === 'verified'
                ? 'bg-surface-card text-on-surface shadow-sm'
                : 'text-text-secondary hover:text-on-surface'
            }`}
          >
            {t.merchantSecondary.tabVerifiedAudit}{' '}
            <span className="font-mono tabular-nums">({verifiedLogs.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
          <span>
            {t.merchantSecondary.auditSummaryVerified}:{' '}
            <strong className="font-mono text-safe tabular-nums">
              {verifiedLogs.length}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t.merchantSecondary.auditSummaryAmount}:{' '}
            <strong className="font-mono text-on-surface tabular-nums">
              ₹{verifiedTotalInr.toLocaleString('en-IN')}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="hidden sm:inline text-text-muted">
            {t.merchantSecondary.auditSummaryFormat}
          </span>
          {viewTab === 'shop' && myReports.length > 0 && (
            <button
              type="button"
              onClick={() => handleExportCsv('shop')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant bg-surface text-on-surface font-semibold hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-primary" />
              <span>{t.merchantSecondary.exportCsvShopBtn}</span>
            </button>
          )}
        </div>
      </section>

      <section className="bg-surface-card border border-outline-variant rounded-md shadow-sm overflow-x-auto">
        {visibleRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-text-secondary">
            {viewTab === 'verified'
              ? t.merchantSecondary.noVerifiedLogs
              : t.merchantSecondary.noReports}
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-secondary border-b border-outline-variant">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.merchantSecondary.colId}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.merchantSecondary.colType}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.merchantSecondary.colZone}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary text-right">
                  {t.merchantSecondary.colAmount}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.merchantSecondary.colDate}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.merchantSecondary.colEvidence}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.merchantSecondary.colStatus}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary text-right">
                  {t.admin.management.colActions}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {visibleRows.map((inc) => (
                <tr
                  key={inc.id}
                  onClick={() => setSelectedIncidentId(inc.id)}
                  className="hover:bg-surface cursor-pointer"
                >
                  <td className="px-4 py-3.5 font-mono text-xs font-semibold text-primary tabular-nums whitespace-nowrap">
                    {inc.id}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-on-surface">
                    {INCIDENT_TYPE_LABELS[inc.type][language]}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-text-secondary">
                    {inc.zone}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs font-semibold text-on-surface text-right tabular-nums whitespace-nowrap">
                    {inc.amount}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-text-secondary tabular-nums whitespace-nowrap">
                    {inc.date} · {inc.time}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold text-on-surface">
                    {inc.evidenceStatus}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={inc.status} language={language} compact />
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    {inc.status === 'verified' ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExportIncident(inc);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>{t.policeExport.btnExportSingle}</span>
                      </button>
                    ) : (
                      <span className="text-xs text-text-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <PoliceReportExportModal
        open={Boolean(exportIncident)}
        incidents={exportIncident ? [exportIncident] : []}
        mode="merchant"
        onClose={() => setExportIncident(null)}
      />
    </div>
  );
}

export function CommunityView() {
  const { registeredMerchants, merchantProfile, activeShopTrust, language } = useApp();
  const t = getText(language);

  const tips =
    language === 'ta'
      ? [
          {
            title: 'திருத்தப்பட்ட பணம் செலுத்திய ஸ்கிரீன்ஷாட்கள்',
            tag: 'உள்ளூர் போக்கு · தி. நகர்',
            body: 'மோசடியாளர்கள் உங்கள் கடைப் பெயருடன் திருத்தப்பட்ட பச்சை UPI வெற்றித் திரையைக் காட்டுவார்கள். எப்போதும் உங்கள் வங்கிச் செயலி அல்லது Soundbox அறிவிப்பை எதிர்பாருங்கள்.',
          },
          {
            title: 'போலி ஒலி & Soundbox ஏமாற்று',
            tag: 'உள்ளூர் போக்கு · பனகல் பார்க்',
            body: 'வாடிக்கையாளரின் தொலைபேசி ஒலிப்பெருக்கியில் வரும் ஒலியை நம்பாதீர்கள். உங்கள் கடையின் பதிவு செய்த Soundbox-இல் ஒலி வந்ததை உறுதி செய்யுங்கள்.',
          },
          {
            title: 'UPI Collect கோரிக்கை ("பணம் பெற ஏற்கவும்") மோசடி',
            tag: 'பாதுகாப்பு பரிந்துரை',
            body: 'UPI PIN உள்ளிடுவது எப்போதும் பணத்தை அனுப்பும்—பெறாது. பணத்தைத் திரும்பப் பெற Collect கோரிக்கையை ஏற்கவோ QR ஸ்கேன் செய்யவோ வேண்டாம்.',
          },
        ]
      : [
          {
            title: 'Edited Payment Success Screenshots',
            tag: 'Local Trend · T. Nagar',
            body: 'Scammers show pre-made or edited green UPI success screens with your shop name typed in. Always wait for your own merchant app notification or soundbox announcement.',
          },
          {
            title: 'Spoofed Audio & Fake Soundbox Alerts',
            tag: 'Local Trend · Panagal Park',
            body: 'Do not rely on audio coming from a customer’s phone speaker. Confirm the announcement originates directly from your shop’s registered soundbox.',
          },
          {
            title: 'UPI Collect Request ("Accept to Receive") Scam',
            tag: 'Safety Recommendation',
            body: 'Entering your UPI PIN always sends money out—never receives money. Never approve a collect request or scan a QR code to receive a refund.',
          },
        ];

  return (
    <div className="p-4 sm:p-6 max-w-5xl w-full mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
            {t.merchantSecondary.communityTitle}
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            {t.merchantSecondary.communitySub}
          </p>
        </div>

        <div className="bg-surface-card border border-outline-variant rounded-md px-4 py-2.5 flex items-center gap-2.5">
          <Users className="w-5 h-5 text-primary" />
          <div>
            <p className="text-xs text-text-secondary">
              {t.merchantSecondary.nearbyMerchants}
            </p>
            <p className="font-title text-base font-bold text-on-surface tabular-nums">
              {138 + registeredMerchants.length}{' '}
              {language === 'ta'
                ? `${merchantProfile.zone} கடைகள்`
                : `Shops in ${merchantProfile.zone}`}
            </p>
          </div>
        </div>
      </div>

      <section className="bg-primary-container/40 border border-primary/20 rounded-md p-4 flex items-start gap-3">
        <Megaphone className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-on-primary-container">
            {t.merchantSecondary.eveningAdvisoryTitle}
          </p>
          <p className="text-sm text-on-surface-secondary mt-0.5">
            {t.merchantSecondary.eveningAdvisoryBody}
          </p>
        </div>
      </section>

      <CommunityLeaderboard
        registeredMerchants={registeredMerchants}
        merchantProfile={merchantProfile}
        activeShopTrust={activeShopTrust}
        language={language}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {tips.map((tip) => (
          <article
            key={tip.title}
            className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-2.5"
          >
            <span className="text-xs font-semibold text-primary">{tip.tag}</span>
            <h2 className="font-title text-base font-semibold text-on-surface">
              {tip.title}
            </h2>
            <p className="text-sm text-text-secondary leading-relaxed">{tip.body}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

export function ShopSettingsView({ mode }: { mode: 'shop' | 'settings' }) {
  const {
    merchantProfile,
    updateMerchantProfile,
    activeShopTrust,
    language,
    setLanguage,
    setPortal,
    pushToast,
    testAudioAlert,
    resetDemoData,
  } = useApp();
  const t = getText(language);
  const [fullName, setFullName] = useState(merchantProfile.fullName);
  const [shopName, setShopName] = useState(merchantProfile.shopName);
  const [address, setAddress] = useState(merchantProfile.address);
  const [zone, setZone] = useState(merchantProfile.zone);
  const [city, setCity] = useState(merchantProfile.city);
  const [pinCode, setPinCode] = useState(merchantProfile.pinCode);
  const [radius, setRadius] = useState<1 | 2 | 5>(merchantProfile.alertRadiusKm);
  const soundbox = merchantProfile.soundboxEnabled;
  const voiceAlerts = merchantProfile.voiceAlertsEnabled ?? true;
  const sirenPattern: SirenPattern = merchantProfile.sirenPattern ?? 'urgent_siren';
  const [smsAlerts, setSmsAlerts] = useState(merchantProfile.smsAlertsEnabled);
  const [shareZoneOnly, setShareZoneOnly] = useState(
    merchantProfile.shareAnonymousZone
  );
  const [saved, setSaved] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateMerchantProfile({
      fullName,
      ownerName: fullName.split(' ')[0] || merchantProfile.ownerName,
      shopName,
      address,
      zone,
      city,
      pinCode,
      alertRadiusKm: radius,
      soundboxEnabled: soundbox,
      voiceAlertsEnabled: voiceAlerts,
      sirenPattern,
      smsAlertsEnabled: smsAlerts,
      shareAnonymousZone: shareZoneOnly,
    });
    setSaved(true);
    pushToast({
      title: language === 'ta' ? 'சுயவிவரம் & அமைப்புகள் சேமிக்கப்பட்டன' : 'Profile & settings saved',
      description: language === 'ta' ? 'உங்கள் விருப்பங்கள் புதுப்பிக்கப்பட்டன.' : 'Your preferences have been updated.',
      variant: 'success',
    });
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="p-4 sm:p-6 max-w-4xl w-full mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded bg-primary-container text-on-primary-container flex items-center justify-center">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-headline text-2xl font-bold text-on-surface">
                {mode === 'shop'
                  ? t.merchantSecondary.shopTitle
                  : t.merchantSecondary.settingsTitle}
              </h1>
              <MerchantTrustBadge
                badge={activeShopTrust.badge}
                score={activeShopTrust.score}
                language={language}
                compact
              />
            </div>
            <p className="text-sm text-text-secondary mt-0.5">
              {merchantProfile.category} · {merchantProfile.phone}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-outline-variant bg-surface-card text-xs font-semibold text-high-risk hover:bg-high-risk-container/40 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{t.merchantSecondary.logout}</span>
        </button>
      </div>

      {mode === 'shop' && <MerchantTrustCertificateWidget />}

      <form
        onSubmit={handleSave}
        className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t.merchantSecondary.fullName}
            </span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t.merchantSecondary.shopName}
            </span>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-xs font-semibold text-on-surface">
              {t.merchantSecondary.shopAddress}
            </span>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t.merchantSecondary.zoneLabel}
            </span>
            <input
              type="text"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                {t.merchantSecondary.cityLabel}
              </span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                {t.merchantSecondary.pinLabel}
              </span>
              <input
                type="text"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm font-mono text-on-surface"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-outline-variant">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t.merchantSecondary.radiusSetting}
            </span>
            <select
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value) as 1 | 2 | 5)}
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            >
              <option value={1}>
                {language === 'ta' ? '1 கி.மீ (அருகிலுள்ள தெரு)' : '1 km (Immediate Street)'}
              </option>
              <option value={2}>
                {language === 'ta' ? '2 கி.மீ (பரிந்துரைக்கப்பட்ட பகுதி)' : '2 km (Recommended Neighbourhood)'}
              </option>
              <option value={5}>
                {language === 'ta' ? '5 கி.மீ (மாவட்ட மண்டலம்)' : '5 km (District Zone)'}
              </option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t.merchantSecondary.languageSetting}
            </span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            >
              <option value="en">English</option>
              <option value="ta">தமிழ் (Tamil)</option>
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-3 pt-3 border-t border-outline-variant">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" />
              <span>{t.merchantSecondary.notifPrivacy}</span>
            </p>
            <button
              type="button"
              onClick={() => {
                updateMerchantProfile({
                  soundboxEnabled: soundbox,
                  voiceAlertsEnabled: voiceAlerts,
                  sirenPattern,
                });
                testAudioAlert();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-primary/40 bg-primary-container/40 text-on-primary-container text-xs font-semibold hover:bg-primary-container cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{t.audioAlerts.testAudioBtn}</span>
            </button>
          </div>

          <label className="flex flex-col gap-1.5 sm:max-w-md">
            <span className="text-xs font-semibold text-on-surface">
              {t.audioAlerts.sirenLabel}
            </span>
            <select
              value={sirenPattern}
              onChange={(e) => {
                const nextPattern = e.target.value as SirenPattern;
                updateMerchantProfile({ sirenPattern: nextPattern });
              }}
              className="min-h-[42px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            >
              <option value="urgent_siren">{t.audioAlerts.sirenUrgent}</option>
              <option value="counter_chime">{t.audioAlerts.sirenChime}</option>
              <option value="pulse_beacon">{t.audioAlerts.sirenBeacon}</option>
            </select>
          </label>

          <label className="flex items-center gap-2.5 text-sm text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={soundbox}
              onChange={(e) => {
                updateMerchantProfile({ soundboxEnabled: e.target.checked });
              }}
              className="rounded text-primary focus:ring-primary"
            />
            <span>{t.merchantSecondary.soundboxOpt}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={voiceAlerts}
              onChange={(e) => {
                updateMerchantProfile({ voiceAlertsEnabled: e.target.checked });
              }}
              className="rounded text-primary focus:ring-primary"
            />
            <span>{t.audioAlerts.voiceOpt}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={smsAlerts}
              onChange={(e) => setSmsAlerts(e.target.checked)}
              className="rounded text-primary focus:ring-primary"
            />
            <span>{t.merchantSecondary.smsAlertsOpt}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={shareZoneOnly}
              onChange={(e) => setShareZoneOnly(e.target.checked)}
              className="rounded text-primary focus:ring-primary"
            />
            <span>{t.merchantSecondary.zonePrivacyOpt}</span>
          </label>
        </div>

        <div className="bg-surface-secondary rounded p-3.5 flex items-center gap-2.5 text-xs text-on-surface-secondary">
          <Lock className="w-4 h-4 text-safe shrink-0" />
          <span>{t.merchantSecondary.securityNotice}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant">
          <button
            type="button"
            onClick={resetDemoData}
            className="text-xs font-semibold text-text-secondary hover:text-high-risk cursor-pointer"
          >
            {t.merchantSecondary.resetDemo}
          </button>

          <div className="flex items-center gap-3">
            {saved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-safe">
                <CheckCircle2 className="w-4 h-4" />
                {t.merchantSecondary.saved}
              </span>
            )}
            <button
              type="submit"
              className="px-5 py-2.5 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container cursor-pointer"
            >
              {t.merchantSecondary.saveChanges}
            </button>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={logoutOpen}
        title={t.merchantSecondary.logoutDialogTitle}
        description={t.merchantSecondary.logoutDialogDesc}
        confirmLabel={t.merchantSecondary.logout}
        tone="danger"
        onCancel={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false);
          setPortal('landing');
        }}
      />
    </div>
  );
}

export function SupportView() {
  const { incidents, language } = useApp();
  const t = getText(language);
  const verifiedIncidents = incidents.filter((i) => i.status === 'verified');
  const [exportOpen, setExportOpen] = useState(false);

  return (
    <div className="p-4 sm:p-6 max-w-4xl w-full mx-auto flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-2xl font-bold text-on-surface">
          {t.merchantSecondary.supportTitle}
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          {t.merchantSecondary.supportSub}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-2">
          <div className="flex items-center gap-2 text-high-risk font-semibold text-sm">
            <PhoneCall className="w-4 h-4" />
            <span>{t.merchantSecondary.helplineTitle}</span>
          </div>
          <p className="font-headline text-2xl font-bold text-on-surface tabular-nums">
            1930
          </p>
          <p className="text-sm text-text-secondary">
            {t.merchantSecondary.helplineDesc}
          </p>
        </div>

        <div className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-deep-navy font-semibold text-sm">
              <FileDown className="w-4 h-4 text-primary" />
              <span>{t.policeExport.supportCardTitle}</span>
            </div>
            <p className="text-sm text-text-secondary leading-relaxed">
              {t.policeExport.supportCardDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>
              {t.policeExport.supportCardBtn} ({verifiedIncidents.length})
            </span>
          </button>
        </div>
      </div>

      <div className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-2">
        <div className="flex items-center gap-2 text-primary font-semibold text-sm">
          <ShieldCheck className="w-4 h-4" />
          <span>{t.merchantSecondary.aboutTitle}</span>
        </div>
        <p className="text-sm text-text-secondary leading-relaxed">
          {t.merchantSecondary.aboutDesc}
        </p>
      </div>

      <PoliceReportExportModal
        open={exportOpen}
        incidents={verifiedIncidents}
        mode="merchant"
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
