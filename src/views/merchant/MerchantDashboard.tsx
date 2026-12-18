import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Award,
  BellRing,
  ClipboardList,
  Hourglass,
  Lightbulb,
  ScanLine,
  Shield,
  Volume2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getText, INCIDENT_TYPE_LABELS } from '../../i18n';
import { BankGatewayStatusWidget } from '../../components/BankGatewayStatusWidget';
import {
  CounterUtrPreCheckModal,
  CounterUtrPreCheckWidget,
} from '../../components/CounterUtrPreCheckWidget';
import { MerchantTrustBadge } from '../../components/MerchantTrustBadge';
import { TrustCertificateModal } from '../../components/MerchantTrustCertificateWidget';
import { DistrictFraudTrendsChart } from '../../components/DistrictFraudTrendsChart';
import { StatusBadge } from '../../components/StatusBadge';

export function MerchantDashboard() {
  const {
    language,
    incidents,
    merchantProfile,
    setMerchantPage,
    setSelectedIncidentId,
    simulateNearbySevereIncident,
    activeShopTrust,
  } = useApp();
  const t = getText(language);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [preCheckModalOpen, setPreCheckModalOpen] = useState(false);

  const nearbyAlerts = incidents.filter(
    (i) => i.distanceKm <= merchantProfile.alertRadiusKm && i.status !== 'flagged'
  );
  const shopReportsCount = incidents.filter((i) => i.reportedByShop).length;
  const underReviewCount = incidents.filter(
    (i) => i.reportedByShop && i.status === 'under_review'
  ).length;

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-5 sm:gap-6 max-w-7xl w-full mx-auto">
      {/* Mobile-First Welcome & Quick Action (matches Merchant_Mobile___Home_Dashboard.html) */}
      <div className="flex flex-col gap-4 lg:hidden">
        <section className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="font-headline text-2xl font-bold text-on-surface">
                {language === 'ta'
                  ? `வணக்கம், ${merchantProfile.ownerName}!`
                  : `Vanakkam, ${merchantProfile.ownerName}!`}
              </h1>
              <p className="text-sm text-text-secondary">{merchantProfile.shopName}</p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-warning-container text-on-warning-container shrink-0 text-xs font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.dashboard.elevatedRisk}</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <MerchantTrustBadge
              badge={activeShopTrust.badge}
              score={activeShopTrust.score}
              language={language}
              compact
            />
            <div className="flex items-center gap-3 text-xs text-text-secondary">
              <span>
                {t.trustBadges.accuracyLabel}:{' '}
                <strong className="text-on-surface tabular-nums">
                  {activeShopTrust.accuracyPercent}%
                </strong>
              </span>
              <span>
                <strong className="font-mono text-primary tabular-nums">
                  {activeShopTrust.rewardPoints.toLocaleString()} {t.leaderboard.pointsUnit}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setMerchantPage('community')}
                className="text-primary font-semibold hover:underline cursor-pointer"
              >
                {t.leaderboard.title.split('&')[0].trim()} &rarr;
              </button>
              <button
                type="button"
                onClick={() => setCertModalOpen(true)}
                className="inline-flex items-center gap-1 text-primary font-semibold hover:underline cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                <span>{t.trustCertificate.ctaOpenModal}</span>
              </button>
            </div>
          </div>
          <p className="text-sm text-text-secondary">
            {language === 'ta'
              ? `${merchantProfile.alertRadiusKm} கி.மீ சுற்றளவில் ${nearbyAlerts.length} செயலில் உள்ள எச்சரிக்கைகள். பொருளை வழங்கும் முன் வங்கி செயலி அல்லது Soundbox சரிபார்க்கவும்.`
              : `${nearbyAlerts.length} active alerts within ${merchantProfile.alertRadiusKm} km. Check your bank app or soundbox before handing over items.`}
          </p>
        </section>

        <button
          type="button"
          onClick={() => setMerchantPage('report')}
          className="w-full min-h-[56px] px-6 py-3.5 rounded bg-high-risk text-on-high-risk shadow-sm flex items-center justify-center gap-2 active:opacity-90 cursor-pointer"
        >
          <AlertOctagon className="w-6 h-6 shrink-0" aria-hidden="true" />
          <span className="font-title text-base font-semibold">
            {t.dashboard.mobileReportCta}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setPreCheckModalOpen(true)}
            className="w-full py-2.5 px-3 rounded border border-primary/40 bg-primary-container/50 text-on-primary-container text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ScanLine className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.counterPreCheck.ctaOpen}</span>
          </button>
          <button
            type="button"
            onClick={simulateNearbySevereIncident}
            className="w-full py-2.5 px-3 rounded border border-high-risk/40 bg-high-risk-container/40 text-on-high-risk-container text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.audioAlerts.simulateBtn}</span>
          </button>
        </div>

        <section className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMerchantPage('alerts')}
            className="text-left bg-surface-card border border-outline-variant rounded-md p-4 flex flex-col gap-1 cursor-pointer"
          >
            <span className="text-xs font-semibold text-text-secondary">
              {t.dashboard.nearbyAlerts}
            </span>
            <span className="font-headline text-2xl font-bold text-high-risk tabular-nums">
              {nearbyAlerts.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMerchantPage('history')}
            className="text-left bg-surface-card border border-outline-variant rounded-md p-4 flex flex-col gap-1 cursor-pointer"
          >
            <span className="text-xs font-semibold text-text-secondary">
              {t.dashboard.incidentsReported}
            </span>
            <span className="font-headline text-2xl font-bold text-primary tabular-nums">
              {shopReportsCount}
            </span>
          </button>
        </section>
      </div>

      {/* Desktop Welcome + Emergency Report CTA (matches Merchant_Web___Merchant_Dashboard.html) */}
      <section className="hidden lg:flex bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex-row items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-headline text-3xl font-bold text-on-surface">
              {t.dashboard.greeting}
            </h1>
            <MerchantTrustBadge
              badge={activeShopTrust.badge}
              score={activeShopTrust.score}
              language={language}
            />
          </div>
          <p className="text-sm text-text-secondary">{t.dashboard.subtitle}</p>
          <div className="flex flex-wrap items-center gap-4 text-xs text-text-secondary pt-0.5">
            <span>
              {t.trustBadges.accuracyLabel}:{' '}
              <strong className="text-on-surface tabular-nums">
                {activeShopTrust.accuracyPercent}%
              </strong>
            </span>
            <span>
              {t.trustBadges.responseLabel}:{' '}
              <strong className="text-on-surface tabular-nums">
                ~{activeShopTrust.avgResponseMinutes} {t.trustBadges.minsUnit}
              </strong>
            </span>
            <span>
              {t.leaderboard.colPoints}:{' '}
              <strong className="font-mono text-primary tabular-nums">
                {activeShopTrust.rewardPoints.toLocaleString()} {t.leaderboard.pointsUnit}
              </strong>{' '}
              ({t.leaderboard.levelLabel} {activeShopTrust.level})
            </span>
            <button
              type="button"
              onClick={() => setMerchantPage('community')}
              className="text-primary font-semibold hover:underline cursor-pointer"
            >
              {t.leaderboard.title.split('&')[0].trim()} &rarr;
            </button>
            <button
              type="button"
              onClick={() => setCertModalOpen(true)}
              className="inline-flex items-center gap-1 text-primary font-semibold hover:underline cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span>{t.trustCertificate.ctaOpenModal}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setPreCheckModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-3.5 min-h-[48px] rounded border border-primary/40 bg-primary-container/40 text-on-primary-container shadow-sm hover:bg-primary-container transition-colors shrink-0 cursor-pointer"
          >
            <ScanLine className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold tracking-wide whitespace-nowrap">
              {t.counterPreCheck.ctaOpen}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMerchantPage('report')}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded bg-high-risk text-on-high-risk shadow-sm hover:bg-on-high-risk-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-high-risk focus-visible:ring-offset-2 transition-colors shrink-0 cursor-pointer"
          >
            <AlertOctagon className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold tracking-wide whitespace-nowrap">
              {t.dashboard.reportCta}
            </span>
          </button>
        </div>
      </section>

      {/* Desktop 4 Summary Cards */}
      <section
        aria-label="Neighbourhood Summary"
        className="hidden lg:grid grid-cols-4 gap-4 items-stretch"
      >
        <article className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col justify-between gap-3 h-full">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-secondary">
              {t.dashboard.nearbyAlerts}
            </h2>
            <BellRing className="w-5 h-5 text-high-risk shrink-0" aria-hidden="true" />
          </header>
          <div>
            <p className="font-headline text-3xl font-bold text-on-surface tabular-nums">
              {nearbyAlerts.length}
            </p>
            <p className="text-sm text-text-secondary mt-0.5">
              {language === 'ta'
                ? `${merchantProfile.alertRadiusKm} கி.மீ சுற்றளவில்`
                : `Within ${merchantProfile.alertRadiusKm} km radius`}
            </p>
          </div>
        </article>

        <article className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col justify-between gap-3 h-full">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-secondary">
              {t.dashboard.incidentsReported}
            </h2>
            <ClipboardList className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
          </header>
          <div>
            <p className="font-headline text-3xl font-bold text-on-surface tabular-nums">
              {shopReportsCount}
            </p>
            <p className="text-sm text-text-secondary mt-0.5">
              {t.dashboard.submittedByShop}
            </p>
          </div>
        </article>

        <article className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col justify-between gap-3 h-full">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-secondary">
              {t.dashboard.underReview}
            </h2>
            <Hourglass className="w-5 h-5 text-warning shrink-0" aria-hidden="true" />
          </header>
          <div>
            <p className="font-headline text-3xl font-bold text-on-surface tabular-nums">
              {underReviewCount}
            </p>
            <p className="text-sm text-text-secondary mt-0.5">
              {t.dashboard.awaitingVerification}
            </p>
          </div>
        </article>

        <article className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col justify-between gap-3 h-full">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-secondary">
              {t.dashboard.riskLevel}
            </h2>
            <Shield className="w-5 h-5 text-warning shrink-0" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-warning-container text-on-warning-container w-fit text-xs font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.dashboard.elevatedRisk}</span>
            </span>
            <p className="text-sm text-text-secondary">{t.dashboard.verifySms}</p>
          </div>
        </article>
      </section>

      {/* Fast Counter UTR & Screenshot Pre-Check */}
      <CounterUtrPreCheckWidget targetPortal="merchant" />

      {/* Live UPI Bank Gateway Status Checker */}
      <BankGatewayStatusWidget
        language={language}
        onReportFakeCredit={() => setMerchantPage('report')}
      />

      {/* 7-Day Fraudulent UPI Payment Trends by District (Recharts) */}
      <DistrictFraudTrendsChart
        incidents={incidents}
        language={language}
        onOpenMap={() => setMerchantPage('map')}
      />

      {/* Neighbourhood Alerts & Local Map Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Nearby Fraud Alerts */}
        <section className="xl:col-span-7 bg-surface-card border border-outline-variant rounded-md p-5 sm:p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-lg font-semibold text-on-surface">
                {t.dashboard.nearbyFraudAlerts}
              </h2>
              <p className="text-sm text-text-secondary">
                {t.dashboard.privacyProtected}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={simulateNearbySevereIncident}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-high-risk/40 bg-high-risk-container/40 text-on-high-risk-container text-xs font-semibold hover:bg-high-risk-container cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{t.audioAlerts.simulateBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setMerchantPage('alerts')}
                className="text-sm font-semibold text-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.dashboard.viewAll}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {nearbyAlerts.slice(0, 3).map((incident) => {
              const typeCopy = INCIDENT_TYPE_LABELS[incident.type];
              return (
                <article
                  key={incident.id}
                  onClick={() => setSelectedIncidentId(incident.id)}
                  className="border border-outline-variant rounded-md p-4 flex flex-col gap-2 hover:border-primary/50 hover:bg-surface/60 transition-colors cursor-pointer"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-title text-base font-semibold text-on-surface">
                        {language === 'ta' ? typeCopy.ta : incident.title}
                      </h3>
                      <p className="text-sm text-text-secondary">
                        {incident.zone} · {incident.distanceLabel} ·{' '}
                        <span className="tabular-nums">{incident.timeAgoLabel}</span>
                      </p>
                    </div>
                    <StatusBadge status={incident.status} language={language} />
                  </div>
                  <p className="text-sm text-text-secondary leading-relaxed">
                    {incident.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Local Fraud Activity Map & Community Updates */}
        <section className="xl:col-span-5 flex flex-col gap-5">
          <div className="bg-surface-card border border-outline-variant rounded-md p-5 sm:p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-lg font-semibold text-on-surface">
                {t.dashboard.localMap}
              </h2>
              <button
                type="button"
                onClick={() => setMerchantPage('map')}
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                {merchantProfile.alertRadiusKm} {language === 'ta' ? 'கி.மீ' : 'km'} · {t.dashboard.expandMap}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setMerchantPage('map')}
              className="text-left block w-full cursor-pointer group"
              aria-label="Open full Fraud Intelligence Map"
            >
              <svg
                viewBox="0 0 360 180"
                className="w-full h-44 rounded bg-surface-secondary border border-outline-variant group-hover:border-primary transition-colors"
                role="img"
                aria-label="Local approximate fraud hotspot map"
              >
                <path
                  d="M0 50 H360 M0 110 H360 M90 0 V180 M200 0 V180 M290 0 V180"
                  stroke="#CBD5E1"
                  strokeWidth="1.5"
                  fill="none"
                />
                <circle
                  cx="180"
                  cy="90"
                  r="68"
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <circle
                  cx="200"
                  cy="85"
                  r="34"
                  fill="#FFEDEA"
                  fillOpacity="0.75"
                  stroke="#DC2626"
                  strokeWidth="1.5"
                />
                <circle
                  cx="115"
                  cy="115"
                  r="24"
                  fill="#FFEEDE"
                  fillOpacity="0.75"
                  stroke="#F59E0B"
                  strokeWidth="1.5"
                />
                <circle cx="200" cy="85" r="6" fill="#DC2626" />
                <circle cx="115" cy="115" r="6" fill="#F59E0B" />
                <rect x="174" y="84" width="12" height="12" rx="3" fill="#2563EB" />
              </svg>
            </button>
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-high-risk" />
                {language === 'ta' ? 'உறுதிப்படுத்தப்பட்டது' : 'Verified'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-warning" />
                {language === 'ta' ? 'மதிப்பாய்வில்' : 'Under Review'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary" />
                {t.map.yourShopZone}
              </span>
            </div>
          </div>

          <div className="bg-surface-card border border-outline-variant rounded-md p-5 sm:p-6 shadow-sm flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-base font-semibold text-on-surface">
                {t.dashboard.communityUpdateTitle}
              </h2>
              <button
                type="button"
                onClick={() => setMerchantPage('community')}
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                {t.dashboard.communityHub}
              </button>
            </div>
            <p className="text-sm text-text-secondary leading-relaxed">
              {t.dashboard.communityUpdateBody}
            </p>
            <div className="pt-2 border-t border-outline-variant mt-1 flex items-center justify-between text-xs text-text-secondary">
              <span>{t.dashboard.securityOverview}</span>
              <span className="font-semibold text-on-surface tabular-nums">
                {t.dashboard.protectedNearby}
              </span>
            </div>
          </div>

          <div className="bg-surface-card border border-outline-variant rounded-md p-5 sm:p-6 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-base font-semibold text-on-surface">
                {t.dashboard.recentIncidents}
              </h2>
              <button
                type="button"
                onClick={() => setMerchantPage('history')}
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                {t.nav.history}
              </button>
            </div>
            <div className="divide-y divide-outline-variant">
              {incidents.slice(0, 3).map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIncidentId(inc.id)}
                  className="w-full py-2.5 text-left flex items-center justify-between gap-2 hover:bg-surface/60 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface truncate">
                      {inc.zone} · {inc.scamTechnique}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {inc.timeAgoLabel} · {inc.reportsCount}{' '}
                      {language === 'ta' ? 'புகார்கள்' : 'reports'}
                    </p>
                  </div>
                  <StatusBadge status={inc.status} language={language} compact />
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Safety Tip Banner (matches Merchant_Mobile___Home_Dashboard.html) */}
          <div className="lg:hidden bg-info-container border border-info/30 rounded-md p-4 flex items-start gap-2.5">
            <Lightbulb
              className="w-5 h-5 text-on-info-container shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="text-sm text-on-info-container">{t.dashboard.safetyTip}</p>
          </div>
        </section>
      </div>

      <TrustCertificateModal
        open={certModalOpen}
        onClose={() => setCertModalOpen(false)}
      />

      <CounterUtrPreCheckModal
        open={preCheckModalOpen}
        onClose={() => setPreCheckModalOpen(false)}
        targetPortal="merchant"
      />
    </div>
  );
}
