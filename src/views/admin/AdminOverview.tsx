import {
  BrainCircuit,
  Megaphone,
  Network,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getText, INCIDENT_TYPE_LABELS } from '../../i18n';
import { StatusBadge } from '../../components/StatusBadge';

export function AdminOverview() {
  const {
    language,
    incidents,
    registeredMerchants,
    alertDrafts,
    updateAlertDraftStatus,
    setAdminPage,
    setReviewIncidentId,
  } = useApp();
  const t = getText(language);

  const totalMerchants = 1244 + registeredMerchants.length;
  const totalReported = 306 + incidents.length;
  const awaitingReview =
    16 + incidents.filter((i) => i.status === 'under_review').length;
  const verifiedCount =
    71 + incidents.filter((i) => i.status === 'verified').length;
  const activeAlertsCount =
    8 + alertDrafts.filter((d) => d.status === 'published').length;
  const flaggedCount =
    6 + incidents.filter((i) => i.status === 'flagged').length;

  const primaryDraft = alertDrafts[0];

  const weeklyTrend =
    language === 'ta'
      ? [
          { day: 'திங்', val: 38 },
          { day: 'செவ்', val: 44 },
          { day: 'புத', val: 41 },
          { day: 'வியா', val: 56 },
          { day: 'வெள்', val: 62 },
          { day: 'சனி', val: 71 },
          { day: 'ஞாயி', val: 54 },
        ]
      : [
          { day: 'Mon', val: 38 },
          { day: 'Tue', val: 44 },
          { day: 'Wed', val: 41 },
          { day: 'Thu', val: 56 },
          { day: 'Fri', val: 62 },
          { day: 'Sat', val: 71 },
          { day: 'Sun', val: 54 },
        ];

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-6 max-w-7xl w-full mx-auto">
      {/* 6 Summary Cards */}
      <section
        aria-label="Admin Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch"
      >
        <article className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-col justify-between gap-1 h-full">
          <span className="text-xs font-medium text-text-secondary">
            {t.admin.kpis.merchants}
          </span>
          <span className="font-headline text-2xl font-semibold text-on-surface tabular-nums">
            {totalMerchants.toLocaleString()}
          </span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-col justify-between gap-1 h-full">
          <span className="text-xs font-medium text-text-secondary">
            {t.admin.kpis.reported}
          </span>
          <span className="font-headline text-2xl font-semibold text-on-surface tabular-nums">
            {totalReported.toLocaleString()}
          </span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-col justify-between gap-1 h-full">
          <span className="text-xs font-medium text-text-secondary">
            {t.admin.kpis.awaiting}
          </span>
          <span className="font-headline text-2xl font-semibold text-on-warning-container tabular-nums">
            {awaitingReview}
          </span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-col justify-between gap-1 h-full">
          <span className="text-xs font-medium text-text-secondary">
            {t.admin.kpis.verified}
          </span>
          <span className="font-headline text-2xl font-semibold text-high-risk tabular-nums">
            {verifiedCount}
          </span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-col justify-between gap-1 h-full">
          <span className="text-xs font-medium text-text-secondary">
            {t.admin.kpis.activeAlerts}
          </span>
          <span className="font-headline text-2xl font-semibold text-primary tabular-nums">
            {activeAlertsCount}
          </span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-col justify-between gap-1 h-full">
          <span className="text-xs font-medium text-text-secondary">
            {t.admin.kpis.flagged}
          </span>
          <span className="font-headline text-2xl font-semibold text-text-secondary tabular-nums">
            {flaggedCount}
          </span>
        </article>
      </section>

      {/* Fraud Activity Overview & Geographic Distribution */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7 bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-lg font-semibold text-on-surface">
                {t.admin.charts.trendTitle}
              </h2>
              <p className="text-xs text-text-secondary">
                {t.admin.charts.trendSub}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAdminPage('analytics')}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              {t.admin.charts.openAnalytics}
            </button>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-36 pt-4">
            {weeklyTrend.map((d) => (
              <div
                key={d.day}
                className="flex flex-col items-center gap-1.5 h-full justify-end"
              >
                <span className="font-mono text-[11px] text-text-secondary tabular-nums">
                  {d.val}
                </span>
                <div
                  className="w-full max-w-[34px] rounded-t bg-primary/85"
                  style={{ height: `${Math.round((d.val / 80) * 100)}%` }}
                />
                <span className="text-xs font-semibold text-text-secondary">
                  {d.day}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-5 bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-lg font-semibold text-on-surface">
              {t.admin.charts.geoTitle}
            </h2>
            <span className="text-xs font-semibold text-warning">
              {t.admin.charts.elevatedZone}
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {[
              { zone: 'T. Nagar & Ranganathan St', pct: 46, count: 142 },
              { zone: 'Pondy Bazaar Corridor', pct: 28, count: 88 },
              { zone: 'Mambalam Station Belt', pct: 16, count: 51 },
              { zone: 'Kodambakkam & Panagal Park', pct: 10, count: 31 },
            ].map((row) => (
              <div key={row.zone} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-on-surface">{row.zone}</span>
                  <span className="font-mono text-text-secondary tabular-nums">
                    {row.count} {language === 'ta' ? 'புகார்கள்' : 'reports'}
                  </span>
                </div>
                <div className="w-full h-2 rounded bg-surface-secondary overflow-hidden">
                  <div
                    className="h-full bg-deep-navy rounded"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Four Core Intelligence Modules */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-title text-lg font-semibold text-on-surface">
            {t.admin.modulesTitle}
          </h2>
          <span className="text-xs font-medium text-text-secondary">
            {t.admin.modulesSub}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          <article className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-3 h-full">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-title text-base font-semibold text-on-surface">
                  <BrainCircuit className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                  <span>{t.admin.modules.behaviourTitle}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded bg-primary-container text-on-primary-container text-xs font-semibold">
                  {t.admin.modules.behaviourTag}
                </span>
              </div>
              <p className="text-sm text-text-secondary leading-relaxed">
                {t.admin.modules.behaviourDesc}
              </p>
            </div>
            <div className="bg-surface-secondary rounded p-3 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface">
                {t.admin.modules.behaviourFoot}
              </span>
              <span className="font-mono text-xs text-primary font-medium whitespace-nowrap">
                {t.admin.modules.behaviourMeta}
              </span>
            </div>
          </article>

          <article className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-3 h-full">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-title text-base font-semibold text-on-surface">
                  <Network className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                  <span>{t.admin.modules.geoTitle}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded bg-warning-container text-on-warning-container text-xs font-semibold">
                  {t.admin.modules.geoTag}
                </span>
              </div>
              <p className="text-sm text-text-secondary leading-relaxed">
                {t.admin.modules.geoDesc}
              </p>
            </div>
            <div className="bg-surface-secondary rounded p-3 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface">
                {t.admin.modules.geoFoot}
              </span>
              <span className="font-mono text-xs text-on-surface-secondary font-medium whitespace-nowrap">
                {t.admin.modules.geoMeta}
              </span>
            </div>
          </article>

          <article className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-3 h-full">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-title text-base font-semibold text-on-surface">
                  <ShieldCheck className="w-5 h-5 text-safe shrink-0" aria-hidden="true" />
                  <span>{t.admin.modules.trustTitle}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded bg-safe-container text-on-safe-container text-xs font-semibold">
                  {t.admin.modules.trustTag}
                </span>
              </div>
              <p className="text-sm text-text-secondary leading-relaxed">
                {t.admin.modules.trustDesc}
              </p>
            </div>
            <div className="bg-surface-secondary rounded p-3 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface">
                {t.admin.modules.trustFoot}
              </span>
              <span className="font-mono text-xs text-on-safe-container font-medium whitespace-nowrap">
                {t.admin.modules.trustMeta}
              </span>
            </div>
          </article>

          <article className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-3 h-full">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-title text-base font-semibold text-on-surface">
                  <Megaphone className="w-5 h-5 text-info shrink-0" aria-hidden="true" />
                  <span>{t.admin.modules.predictTitle}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded bg-info-container text-on-info-container text-xs font-semibold">
                  {primaryDraft?.status === 'published'
                    ? t.admin.modules.predictPublished
                    : t.admin.modules.predictDraft}
                </span>
              </div>
              <p className="text-sm text-text-secondary leading-relaxed">
                {t.admin.modules.predictDesc}
              </p>
            </div>
            <div className="bg-surface-secondary rounded p-3 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface">
                {t.admin.modules.predictFoot}
              </span>
              {primaryDraft?.status === 'pending' ? (
                <button
                  type="button"
                  onClick={() => updateAlertDraftStatus(primaryDraft.id, 'published')}
                  className="font-mono text-xs text-primary font-semibold hover:underline cursor-pointer whitespace-nowrap"
                >
                  {t.admin.modules.approveDraft}
                </button>
              ) : (
                <span className="font-mono text-xs text-on-safe-container font-medium whitespace-nowrap">
                  {t.admin.modules.alertActive}
                </span>
              )}
            </div>
          </article>
        </div>
      </section>

      {/* Recent Incident Queue Table */}
      <section className="bg-surface-card border border-outline-variant rounded-md shadow-sm overflow-x-auto">
        <div className="p-6 border-b border-outline-variant flex items-center justify-between gap-2">
          <h2 className="font-title text-lg font-semibold text-on-surface">
            {t.admin.queueTitle}
          </h2>
          <button
            type="button"
            onClick={() => setAdminPage('incidents')}
            className="text-sm font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap"
          >
            {t.admin.openQueue}
          </button>
        </div>

        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-secondary border-b border-outline-variant">
            <tr>
              <th
                scope="col"
                className="px-4 py-3 text-xs font-semibold text-on-surface-secondary"
              >
                {t.merchantSecondary.colId}
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-xs font-semibold text-on-surface-secondary"
              >
                {t.merchantSecondary.colType}
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-xs font-semibold text-on-surface-secondary"
              >
                {t.admin.management.colLocation}
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-xs font-semibold text-on-surface-secondary"
              >
                {t.admin.management.colScore}
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-xs font-semibold text-on-surface-secondary"
              >
                {t.merchantSecondary.colStatus}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {incidents.slice(0, 5).map((inc) => (
              <tr
                key={inc.id}
                onClick={() => {
                  setReviewIncidentId(inc.id);
                  setAdminPage('review');
                }}
                className="hover:bg-surface cursor-pointer transition-colors"
              >
                <td className="px-4 py-3.5 font-mono text-xs font-medium text-primary tabular-nums whitespace-nowrap">
                  {inc.id}
                </td>
                <td className="px-4 py-3.5 text-sm text-on-surface">
                  {INCIDENT_TYPE_LABELS[inc.type][language]}
                </td>
                <td className="px-4 py-3.5 text-sm text-text-secondary">
                  {inc.cityArea}
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-on-surface tabular-nums">
                  {inc.confidenceLabel} ({inc.reportsCount}{' '}
                  {language === 'ta'
                    ? 'புகார்கள்'
                    : inc.reportsCount === 1
                      ? 'report'
                      : 'reports'}
                  )
                </td>
                <td className="px-4 py-3.5">
                  <StatusBadge status={inc.status} language={language} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
