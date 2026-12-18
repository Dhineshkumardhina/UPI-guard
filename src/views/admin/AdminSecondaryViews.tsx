import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  FileDown,
  MapPin,
  RotateCcw,
  ShieldCheck,
  UserX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getTechniqueLabel,
  getText,
  INCIDENT_TYPE_LABELS,
  STATUS_LABELS,
} from '../../i18n';
import { FraudIncident, IncidentType, VerificationStatus } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EvidencePreviewPanel } from '../../components/EvidencePreviewPanel';
import { MerchantTrustBadge } from '../../components/MerchantTrustBadge';
import { PoliceReportExportModal } from '../../components/PoliceReportExportModal';
import { buildDistrictRiskClusters } from '../../utils/districtHeatmap';
import { computeMerchantTrust } from '../../utils/trustScore';

export function AdminIncidentManagement() {
  const {
    incidents,
    language,
    setReviewIncidentId,
    setAdminPage,
  } = useApp();
  const t = getText(language);
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | IncidentType>('all');
  const [confidenceFilter, setConfidenceFilter] = useState<'all' | 'High' | 'Medium' | 'Low'>('all');
  const [zoneQuery, setZoneQuery] = useState('');
  const [exportTargets, setExportTargets] = useState<FraudIncident[] | null>(null);

  const verifiedIncidents = incidents.filter((inc) => inc.status === 'verified');

  const filtered = incidents.filter((inc) => {
    if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
    if (typeFilter !== 'all' && inc.type !== typeFilter) return false;
    if (confidenceFilter !== 'all' && inc.confidenceLabel !== confidenceFilter)
      return false;
    if (
      zoneQuery.trim() &&
      !inc.zone.toLowerCase().includes(zoneQuery.toLowerCase()) &&
      !inc.id.toLowerCase().includes(zoneQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="p-4 sm:p-6 max-w-7xl w-full mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold text-on-surface">
            {t.admin.management.title}
          </h2>
          <p className="text-sm text-text-secondary mt-1">
            {t.admin.management.sub}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExportTargets(verifiedIncidents)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <FileDown className="w-4 h-4" />
          <span>
            {t.policeExport.btnExportBatch} ({verifiedIncidents.length})
          </span>
        </button>
      </div>

      {/* Comprehensive Filters */}
      <section className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-wrap items-center gap-3">
        <input
          type="search"
          placeholder={t.admin.management.searchPlaceholder}
          value={zoneQuery}
          onChange={(e) => setZoneQuery(e.target.value)}
          className="min-h-10 px-3 py-1.5 rounded border border-outline bg-surface text-xs text-on-surface"
        />

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | VerificationStatus)
          }
          className="min-h-10 rounded border border-outline bg-surface-card text-xs font-semibold text-on-surface px-3 py-1.5"
        >
          <option value="all">{t.admin.management.allStatuses}</option>
          <option value="under_review">{STATUS_LABELS.under_review[language]}</option>
          <option value="verified">{STATUS_LABELS.verified[language]}</option>
          <option value="elevated_risk">{STATUS_LABELS.elevated_risk[language]}</option>
          <option value="low_confidence">{STATUS_LABELS.low_confidence[language]}</option>
          <option value="unsubstantiated">{STATUS_LABELS.unsubstantiated[language]}</option>
          <option value="flagged">{STATUS_LABELS.flagged[language]}</option>
        </select>

        <select
          aria-label="Filter by type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | IncidentType)}
          className="min-h-10 rounded border border-outline bg-surface-card text-xs font-semibold text-on-surface px-3 py-1.5"
        >
          <option value="all">{t.map.allTypes}</option>
          <option value="fake_screenshot">{INCIDENT_TYPE_LABELS.fake_screenshot[language]}</option>
          <option value="not_received">{INCIDENT_TYPE_LABELS.not_received[language]}</option>
          <option value="suspicious_behaviour">{INCIDENT_TYPE_LABELS.suspicious_behaviour[language]}</option>
          <option value="fake_confirmation">{INCIDENT_TYPE_LABELS.fake_confirmation[language]}</option>
          <option value="other_suspicious">{INCIDENT_TYPE_LABELS.other_suspicious[language]}</option>
        </select>

        <select
          aria-label="Filter by confidence"
          value={confidenceFilter}
          onChange={(e) =>
            setConfidenceFilter(
              e.target.value as 'all' | 'High' | 'Medium' | 'Low'
            )
          }
          className="min-h-10 rounded border border-outline bg-surface-card text-xs font-semibold text-on-surface px-3 py-1.5"
        >
          <option value="all">{t.admin.management.allConfidence}</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
      </section>

      <section className="bg-surface-card border border-outline-variant rounded-md shadow-sm overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-text-secondary">
            {t.admin.management.noMatch}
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
                  {t.admin.management.colLocation}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.merchantSecondary.colDate}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.admin.management.colMerchantRef}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.admin.management.colScore}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  {t.admin.management.colStatus}
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary text-right">
                  {t.admin.management.colActions}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.map((inc) => (
                <tr key={inc.id} className="hover:bg-surface">
                  <td className="px-4 py-3.5 font-mono text-xs font-semibold text-primary tabular-nums whitespace-nowrap">
                    {inc.id}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-on-surface">
                    {INCIDENT_TYPE_LABELS[inc.type][language]}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-text-secondary">
                    {inc.zone}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-text-secondary tabular-nums whitespace-nowrap">
                    {inc.date} {inc.time}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-on-surface">
                    {inc.merchantRef}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-on-surface tabular-nums">
                    {inc.confidenceScore}/100 ({inc.confidenceLabel})
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={inc.status} language={language} compact />
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      {inc.status === 'verified' && (
                        <button
                          type="button"
                          onClick={() => setExportTargets([inc])}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-outline-variant bg-surface text-on-surface text-xs font-semibold hover:bg-surface-secondary cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5 text-primary" />
                          <span>{t.policeExport.btnExportSingle}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setReviewIncidentId(inc.id);
                          setAdminPage('review');
                        }}
                        className="px-3 py-1.5 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-on-primary-container cursor-pointer"
                      >
                        {t.admin.management.reviewCase}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <PoliceReportExportModal
        open={Boolean(exportTargets)}
        incidents={exportTargets ?? []}
        mode="admin"
        onClose={() => setExportTargets(null)}
      />
    </div>
  );
}

export function AdminIncidentReview() {
  const {
    incidents,
    reviewIncidentId,
    setReviewIncidentId,
    language,
    updateIncidentStatus,
    requestAdditionalEvidence,
    attachIncidentAiAnalysis,
  } = useApp();
  const t = getText(language);

  const incident =
    incidents.find((i) => i.id === reviewIncidentId) ?? incidents[0];

  const [pendingAction, setPendingAction] = useState<{
    status: VerificationStatus;
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
  } | null>(null);
  const [policeExportOpen, setPoliceExportOpen] = useState(false);

  if (!incident) return null;

  const related = incidents.filter(
    (i) => i.id !== incident.id && (i.type === incident.type || i.distanceKm <= 1.2)
  );

  return (
    <div className="p-4 sm:p-6 max-w-7xl w-full mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs font-semibold text-primary bg-primary-container px-2.5 py-1 rounded">
              {incident.id}
            </span>
            <StatusBadge status={incident.status} language={language} />
          </div>
          <h2 className="font-headline text-2xl font-bold text-on-surface mt-1.5">
            {t.admin.review.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={incident.status !== 'verified'}
            onClick={() => setPoliceExportOpen(true)}
            title={
              incident.status === 'verified'
                ? t.policeExport.btnExportSingle
                : t.policeExport.requiresVerification
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold transition-colors ${
              incident.status === 'verified'
                ? 'bg-deep-navy text-white hover:bg-slate-800 cursor-pointer'
                : 'bg-surface-secondary text-text-muted border border-outline-variant cursor-not-allowed'
            }`}
          >
            <FileDown className="w-4 h-4" />
            <span>{t.policeExport.btnExportSingle}</span>
          </button>

          <select
            aria-label="Select incident to review"
            value={incident.id}
            onChange={(e) => setReviewIncidentId(e.target.value)}
            className="min-h-10 rounded border border-outline bg-surface-card text-xs font-semibold text-on-surface px-3 py-2"
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.id} — {inc.zone}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Investigation Details */}
        <div className="xl:col-span-8 flex flex-col gap-5">
          <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
            <h3 className="font-title text-base font-semibold text-on-surface">
              {t.admin.review.descAndEvidence}
            </h3>
            <p className="text-sm text-on-surface leading-relaxed bg-surface border border-outline-variant rounded p-4">
              {incident.description}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-surface-secondary rounded p-3">
                <p className="text-text-secondary">{t.admin.review.technique}</p>
                <p className="font-semibold text-on-surface mt-0.5">
                  {getTechniqueLabel(incident.scamTechnique, language)}
                </p>
              </div>
              <div className="bg-surface-secondary rounded p-3">
                <p className="text-text-secondary">{t.admin.review.evidenceStatus}</p>
                <p className="font-semibold text-on-surface mt-0.5">
                  {incident.evidenceStatus}
                </p>
              </div>
              <div className="bg-surface-secondary rounded p-3">
                <p className="text-text-secondary">{t.admin.review.duplicateCheck}</p>
                <p className="font-semibold text-on-surface mt-0.5">
                  {incident.duplicateCheck}
                </p>
              </div>
              <div className="bg-surface-secondary rounded p-3">
                <p className="text-text-secondary">{t.admin.review.proximity}</p>
                <p className="font-semibold text-on-surface mt-0.5">
                  {incident.zone} ({incident.distanceLabel})
                </p>
              </div>
            </div>

            <EvidencePreviewPanel
              title={incident.title}
              amount={incident.amount}
              evidenceName={incident.evidenceName}
              evidenceDataUrl={incident.evidenceDataUrl}
              aiAnalysis={incident.aiEvidenceAnalysis}
              language={language}
              notes={incident.description}
              allowAiTrigger
              onAnalysisComplete={(analysis) =>
                attachIncidentAiAnalysis(incident.id, analysis)
              }
            />
          </section>

          <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-3">
            <h3 className="font-title text-base font-semibold text-on-surface">
              {t.admin.review.relatedTitle} ({related.length})
            </h3>
            <div className="divide-y divide-outline-variant">
              {related.slice(0, 3).map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => setReviewIncidentId(rel.id)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-surface/60 cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-on-surface">
                      <span className="font-mono text-primary mr-2">{rel.id}</span>
                      {INCIDENT_TYPE_LABELS[rel.type][language]}
                    </p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {rel.zone} · {rel.distanceLabel} · {rel.reportsCount}{' '}
                      {language === 'ta' ? 'புகார்கள்' : 'reports'}
                    </p>
                  </div>
                  <StatusBadge status={rel.status} language={language} compact />
                </button>
              ))}
            </div>
          </section>

          <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-3">
            <h3 className="font-title text-base font-semibold text-on-surface">
              {t.admin.review.historyTitle}
            </h3>
            <ul className="flex flex-col gap-2.5">
              {incident.reviewHistory.map((item, idx) => (
                <li
                  key={idx}
                  className="text-xs border-b border-outline-variant last:border-none pb-2 last:pb-0 flex flex-wrap justify-between gap-2"
                >
                  <span>
                    <strong className="text-on-surface">{item.actor}:</strong>{' '}
                    <span className="text-text-secondary">{item.note}</span>
                  </span>
                  <span className="font-mono text-text-muted tabular-nums">
                    {item.timestamp}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right: Advisory Confidence & Reviewer Actions */}
        <aside className="xl:col-span-4 flex flex-col gap-5">
          <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-3">
            <h3 className="font-title text-base font-semibold text-on-surface">
              {t.admin.review.confidenceTitle}
            </h3>
            <p className="text-xs text-text-secondary">
              {t.admin.review.confidenceNote}
            </p>
            <div className="bg-surface-secondary rounded p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-text-secondary">
                  {t.admin.review.advisorySignal}
                </p>
                <p className="font-headline text-2xl font-bold text-on-surface tabular-nums">
                  {incident.confidenceScore}/100
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-text-secondary">
                  {t.admin.review.independentReports}
                </p>
                <p className="font-headline text-2xl font-bold text-primary tabular-nums">
                  {incident.reportsCount}
                </p>
              </div>
            </div>
          </section>

          <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-2.5">
            <h3 className="font-title text-base font-semibold text-on-surface mb-1">
              {t.admin.review.actionsTitle}
            </h3>

            <button
              type="button"
              onClick={() =>
                updateIncidentStatus(
                  incident.id,
                  'under_review',
                  'Marked Under Review by A. Kavitha'
                )
              }
              className="w-full py-2.5 px-4 rounded bg-warning-container text-on-warning-container text-xs font-semibold hover:opacity-90 cursor-pointer text-left"
            >
              {t.admin.review.action1}
            </button>

            <button
              type="button"
              onClick={() => requestAdditionalEvidence(incident.id)}
              className="w-full py-2.5 px-4 rounded border border-outline-variant bg-surface text-on-surface text-xs font-semibold hover:bg-surface-secondary cursor-pointer text-left"
            >
              {t.admin.review.action2}
            </button>

            <button
              type="button"
              onClick={() =>
                setPendingAction({
                  status: 'verified',
                  title:
                    language === 'ta'
                      ? 'உறுதிப்படுத்தப்பட்ட சம்பவமாகக் குறிக்கவா?'
                      : 'Confirm Verified Incident?',
                  description:
                    language === 'ta'
                      ? `${incident.id} உறுதிப்படுத்தப்பட்டால் ${incident.zone} பகுதியில் எச்சரிக்கை உயர்த்தப்படும்.`
                      : `Marking ${incident.id} as Verified will elevate community alerts within ${incident.zone}.`,
                  confirmLabel:
                    language === 'ta' ? 'உறுதிப்படுத்தப்பட்டது' : 'Mark as Verified',
                  tone: 'primary',
                })
              }
              className="w-full py-2.5 px-4 rounded bg-high-risk text-on-high-risk text-xs font-semibold hover:bg-on-high-risk-container cursor-pointer text-left"
            >
              {t.admin.review.action3}
            </button>

            <button
              type="button"
              onClick={() =>
                setPendingAction({
                  status: 'unsubstantiated',
                  title:
                    language === 'ta'
                      ? 'ஆதாரமற்றது எனக் குறிக்கவா?'
                      : 'Mark Report Unsubstantiated?',
                  description:
                    language === 'ta'
                      ? `இது ${incident.id} வழக்கை எச்சரிக்கை வெளியிடாமல் மூடும்.`
                      : `This closes ${incident.id} without issuing a community alert.`,
                  confirmLabel:
                    language === 'ta' ? 'ஆதாரமற்றது' : 'Mark Unsubstantiated',
                  tone: 'danger',
                })
              }
              className="w-full py-2.5 px-4 rounded border border-outline-variant bg-surface-card text-on-surface text-xs font-semibold hover:bg-surface-secondary cursor-pointer text-left"
            >
              {t.admin.review.action4}
            </button>

            <button
              type="button"
              onClick={() =>
                setPendingAction({
                  status: 'flagged',
                  title:
                    language === 'ta'
                      ? 'தவறான புகாரை நிராகரிக்கவா?'
                      : 'Reject Malicious Report?',
                  description:
                    language === 'ta'
                      ? `${incident.id} நிராகரிக்கப்பட்டு வணிகர் ஊட்டங்களிலிருந்து நீக்கப்படும்.`
                      : `Rejecting ${incident.id} removes it from merchant feeds and logs the flag in the audit trail.`,
                  confirmLabel:
                    language === 'ta' ? 'புகாரை நிராகரி' : 'Reject Malicious Report',
                  tone: 'danger',
                })
              }
              className="w-full py-2.5 px-4 rounded border border-high-risk/40 bg-high-risk-container/40 text-on-high-risk-container text-xs font-semibold hover:bg-high-risk-container cursor-pointer text-left"
            >
              {t.admin.review.action5}
            </button>

            <div className="pt-3 mt-1 border-t border-outline-variant flex flex-col gap-2">
              <button
                type="button"
                disabled={incident.status !== 'verified'}
                onClick={() => setPoliceExportOpen(true)}
                className={`w-full py-2.5 px-4 rounded text-xs font-semibold inline-flex items-center justify-center gap-2 ${
                  incident.status === 'verified'
                    ? 'bg-deep-navy text-white hover:bg-slate-800 cursor-pointer'
                    : 'bg-surface-secondary text-text-muted border border-outline-variant cursor-not-allowed'
                }`}
              >
                <FileDown className="w-4 h-4" />
                <span>{t.policeExport.btnExportSingle}</span>
              </button>
              {incident.status !== 'verified' && (
                <p className="text-[11px] text-text-secondary leading-snug">
                  {t.policeExport.requiresVerification}
                </p>
              )}
            </div>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title ?? ''}
        description={pendingAction?.description ?? ''}
        confirmLabel={pendingAction?.confirmLabel ?? 'Confirm'}
        tone={pendingAction?.tone ?? 'primary'}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          if (pendingAction) {
            updateIncidentStatus(
              incident.id,
              pendingAction.status,
              `${pendingAction.confirmLabel} by A. Kavitha`
            );
          }
          setPendingAction(null);
        }}
      />

      <PoliceReportExportModal
        open={policeExportOpen}
        incidents={[incident]}
        mode="admin"
        onClose={() => setPoliceExportOpen(false)}
      />
    </div>
  );
}

export function AdminAnalyticsView() {
  const { incidents, language } = useApp();
  const t = getText(language);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ dragging: false, sx: 0, sy: 0, ox: 0, oy: 0 });

  const counts = {
    fake_screenshot: incidents.filter((i) => i.type === 'fake_screenshot').length,
    not_received: incidents.filter((i) => i.type === 'not_received').length,
    suspicious_behaviour: incidents.filter((i) => i.type === 'suspicious_behaviour')
      .length,
    fake_confirmation: incidents.filter((i) => i.type === 'fake_confirmation').length,
    other_suspicious: incidents.filter((i) => i.type === 'other_suspicious').length,
  };
  const maxVal = Math.max(1, ...Object.values(counts));

  const bars = [
    { label: INCIDENT_TYPE_LABELS.fake_screenshot[language], count: counts.fake_screenshot, color: 'bg-high-risk' },
    { label: INCIDENT_TYPE_LABELS.not_received[language], count: counts.not_received, color: 'bg-warning' },
    { label: INCIDENT_TYPE_LABELS.fake_confirmation[language], count: counts.fake_confirmation, color: 'bg-primary' },
    { label: INCIDENT_TYPE_LABELS.suspicious_behaviour[language], count: counts.suspicious_behaviour, color: 'bg-info' },
    { label: INCIDENT_TYPE_LABELS.other_suspicious[language], count: counts.other_suspicious, color: 'bg-deep-navy' },
  ];

  const vw = 420 / zoom;
  const vh = 200 / zoom;
  const vx = 210 - vw / 2 - pan.x / zoom;
  const vy = 100 - vh / 2 - pan.y / zoom;

  return (
    <div className="p-4 sm:p-6 max-w-7xl w-full mx-auto flex flex-col gap-6">
      <div>
        <h2 className="font-headline text-2xl font-bold text-on-surface">
          {t.admin.analytics.title}
        </h2>
        <p className="text-sm text-text-secondary mt-1">
          {t.admin.analytics.sub}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <h3 className="font-title text-base font-semibold text-on-surface">
            {t.admin.analytics.techniquesTitle}
          </h3>
          <div className="flex flex-col gap-4">
            {bars.map((b) => (
              <div key={b.label} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-on-surface">{b.label}</span>
                  <span className="font-mono text-xs font-semibold text-text-secondary tabular-nums">
                    {b.count} {t.admin.analytics.clustersUnit}
                  </span>
                </div>
                <div className="w-full h-3 rounded bg-surface-secondary overflow-hidden">
                  <div
                    className={`h-full rounded ${b.color}`}
                    style={{ width: `${Math.round((b.count / maxVal) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-title text-base font-semibold text-on-surface">
              {t.admin.analytics.hotspotsTitle}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={t.map.zoomIn}
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.3).toFixed(2))))}
                className="w-7 h-7 rounded border border-outline-variant flex items-center justify-center hover:bg-surface-secondary cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={t.map.zoomOut}
                onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.3).toFixed(2))))}
                className="w-7 h-7 rounded border border-outline-variant flex items-center justify-center hover:bg-surface-secondary cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={t.map.resetView}
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="w-7 h-7 rounded border border-outline-variant flex items-center justify-center hover:bg-surface-secondary cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          </div>
          <svg
            viewBox={`${vx} ${vy} ${vw} ${vh}`}
            onPointerDown={(e) => {
              dragRef.current = {
                dragging: true,
                sx: e.clientX,
                sy: e.clientY,
                ox: pan.x,
                oy: pan.y,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.dragging) return;
              setPan({
                x: Math.max(-120, Math.min(120, dragRef.current.ox + (e.clientX - dragRef.current.sx))),
                y: Math.max(-70, Math.min(70, dragRef.current.oy + (e.clientY - dragRef.current.sy))),
              });
            }}
            onPointerUp={(e) => {
              dragRef.current.dragging = false;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            className="w-full h-48 rounded bg-surface-secondary border border-outline-variant touch-none cursor-grab active:cursor-grabbing"
            role="img"
            aria-label="Admin geospatial hotspot distribution"
          >
            <defs>
              <radialGradient id="adm-heat-critical" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#DC2626" stopOpacity="0.62" />
                <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="adm-heat-elevated" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="adm-heat-moderate" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path
              d="M-80 55 H500 M-80 125 H500 M105 -40 V240 M220 -40 V240 M330 -40 V240"
              stroke="#CBD5E1"
              strokeWidth="1.5"
              fill="none"
            />
            {buildDistrictRiskClusters(incidents, 5).map((cluster) => {
              const cx = Math.round((cluster.mapX / 640) * 420);
              const cy = Math.round((cluster.mapY / 380) * 200);
              const grad =
                cluster.riskTier === 'critical'
                  ? 'adm-heat-critical'
                  : cluster.riskTier === 'elevated'
                    ? 'adm-heat-elevated'
                    : 'adm-heat-moderate';
              const dot =
                cluster.riskTier === 'critical'
                  ? '#DC2626'
                  : cluster.riskTier === 'elevated'
                    ? '#F59E0B'
                    : '#0EA5E9';
              return (
                <g key={cluster.id}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={22 + cluster.heatIntensity * 0.34}
                    fill={`url(#${grad})`}
                  />
                  <circle cx={cx} cy={cy} r="7.5" fill={dot} />
                </g>
              );
            })}
          </svg>
          <div className="flex items-center gap-4 text-xs text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-high-risk" /> T. Nagar Cluster
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-warning" /> Pondy Bazaar
            </span>
            <span className="ml-auto font-mono text-[11px] tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

export function AdminTrustEngineView() {
  const { incidents, registeredMerchants, language } = useApp();
  const t = getText(language);
  const verifiedCount = incidents.filter((i) => i.status === 'verified').length;
  const underReviewCount = incidents.filter((i) => i.status === 'under_review').length;
  const lowCount = incidents.filter((i) => i.status === 'low_confidence').length;

  const merchantRankings = [...registeredMerchants]
    .map((m) => ({ merchant: m, metrics: computeMerchantTrust(m) }))
    .sort((a, b) => b.metrics.rewardPoints - a.metrics.rewardPoints);

  return (
    <div className="p-4 sm:p-6 max-w-6xl w-full mx-auto flex flex-col gap-5">
      <div>
        <h2 className="font-headline text-2xl font-bold text-on-surface">
          {t.admin.trustPage.title}
        </h2>
        <p className="text-sm text-text-secondary mt-1">
          {t.admin.trustPage.sub}
        </p>
      </div>

      <div className="bg-info-container border border-info/30 rounded-md p-4 flex items-start gap-3 text-xs text-on-info-container">
        <BrainCircuit className="w-5 h-5 shrink-0" />
        <div>
          <p className="font-semibold">{t.admin.trustPage.bannerTitle}</p>
          <p className="mt-0.5">{t.admin.trustPage.bannerBody}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-2">
          <span className="text-xs font-semibold text-info">
            {language === 'ta'
              ? `நிலை 1 · குறைந்த நம்பகத்தன்மை (${lowCount})`
              : `Level 1 · Low Confidence (${lowCount})`}
          </span>
          <h3 className="font-title text-base font-semibold text-on-surface">
            {language === 'ta' ? '1 தனிப்பட்ட புகார்' : '1 Uncorroborated Report'}
          </h3>
          <p className="text-sm text-text-secondary">
            {language === 'ta'
              ? 'அவசர எச்சரிக்கையைத் தூண்டாமல் வரைபட அடுக்குகளில் அமைதியாகக் காட்டப்படும்.'
              : 'Displayed quietly on map layers without triggering high-urgency neighbourhood alerts.'}
          </p>
        </div>

        <div className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-2">
          <span className="text-xs font-semibold text-warning">
            {language === 'ta'
              ? `நிலை 2 · மதிப்பாய்வில் (${underReviewCount})`
              : `Level 2 · Under Review (${underReviewCount})`}
          </span>
          <h3 className="font-title text-base font-semibold text-on-surface">
            {language === 'ta' ? '2+ சுயாதீன புகார்கள்' : '2+ Independent Reports'}
          </h3>
          <p className="text-sm text-text-secondary">
            {language === 'ta'
              ? 'நகல் புகார்களைச் சரிபார்த்து மனித மதிப்பாய்வாளர்களுக்குத் தொகுப்பை அனுப்புகிறது.'
              : 'Geospatial engine checks for duplicate submissions and routes cluster to human reviewers.'}
          </p>
        </div>

        <div className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-2">
          <span className="text-xs font-semibold text-high-risk">
            {language === 'ta'
              ? `நிலை 3 · மனித சரிபார்ப்பு (${verifiedCount})`
              : `Level 3 · Human Verified (${verifiedCount})`}
          </span>
          <h3 className="font-title text-base font-semibold text-on-surface">
            {language === 'ta' ? 'மதிப்பாய்வாளர் உறுதி நிலை' : 'Reviewer Confirmed Gate'}
          </h3>
          <p className="text-sm text-text-secondary">
            {language === 'ta'
              ? 'உறுதிப்படுத்தப்பட்ட பகுதி எச்சரிக்கைகளை வெளியிட நிர்வாகி ஒப்புதல் தேவை.'
              : 'Requires duplicate screening and administrator sign-off before issuing verified neighbourhood warnings.'}
          </p>
        </div>
      </div>

      {/* Community Merchant Trust Scoring & Badges */}
      <section className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-title text-base font-semibold text-on-surface">
              {t.trustBadges.leaderboardTitle}
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              {t.trustBadges.formulaNote}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {merchantRankings.map(({ merchant: m, metrics }, idx) => (
            <div
              key={m.id}
              className="border border-outline-variant rounded p-3.5 bg-surface flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-on-surface">
                  #{idx + 1} {m.shopName}
                </p>
                <p className="text-xs text-text-secondary mt-0.5 tabular-nums">
                  {m.zone} · {metrics.accuracyPercent}% {t.trustBadges.accuracyLabel} ·{' '}
                  {metrics.rewardPoints.toLocaleString()} {t.leaderboard.pointsUnit}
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
      </section>
    </div>
  );
}

export function AdminMerchantsView() {
  const { registeredMerchants, toggleMerchantSuspension, language } = useApp();
  const t = getText(language);
  const [confirmTarget, setConfirmTarget] = useState<{
    id: string;
    name: string;
    isSuspended: boolean;
  } | null>(null);

  return (
    <div className="p-4 sm:p-6 max-w-6xl w-full mx-auto flex flex-col gap-5">
      <div>
        <h2 className="font-headline text-2xl font-bold text-on-surface">
          {t.admin.merchantsPage.title}
        </h2>
        <p className="text-sm text-text-secondary mt-1">
          {t.admin.merchantsPage.sub}
        </p>
      </div>

      <section className="bg-surface-card border border-outline-variant rounded-md shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-secondary border-b border-outline-variant">
            <tr>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.merchantsPage.colId}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.merchantsPage.colShop}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.merchantsPage.colZone}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.trustBadges.adminColTrust}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.trustBadges.adminColMetrics}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.merchantsPage.colReports}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.merchantsPage.colStatus}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary text-right">
                {t.admin.merchantsPage.colControls}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {registeredMerchants.map((m) => {
              const trust = computeMerchantTrust(m);
              return (
              <tr key={m.id} className="hover:bg-surface">
                <td className="px-4 py-3.5 font-mono text-xs text-primary tabular-nums">
                  {m.id}
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-sm font-semibold text-on-surface">{m.shopName}</p>
                  <p className="text-xs text-text-secondary">
                    {m.ownerName} · {m.category}
                  </p>
                </td>
                <td className="px-4 py-3.5 text-sm text-text-secondary">{m.zone}</td>
                <td className="px-4 py-3.5">
                  <MerchantTrustBadge
                    badge={trust.badge}
                    score={trust.score}
                    language={language}
                    compact
                  />
                </td>
                <td className="px-4 py-3.5 text-xs text-on-surface tabular-nums whitespace-nowrap">
                  <span className="font-semibold text-safe">
                    {trust.accuracyPercent}%
                  </span>{' '}
                  · {trust.avgResponseMinutes} {t.trustBadges.minsUnit} ·{' '}
                  <span className="font-mono font-semibold text-primary">
                    {trust.rewardPoints} {t.leaderboard.pointsUnit}
                  </span>
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-on-surface tabular-nums">
                  {m.reportsSubmitted} ({trust.verifiedReportsCount}✓)
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-semibold ${
                      m.accountStatus === 'Active'
                        ? 'bg-safe-container text-on-safe-container'
                        : 'bg-high-risk-container text-on-high-risk-container'
                    }`}
                  >
                    {m.accountStatus === 'Active' ? (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {m.accountStatus}
                  </span>
                </td>
                <td className="px-4 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmTarget({
                        id: m.id,
                        name: m.shopName,
                        isSuspended: m.accountStatus === 'Suspended',
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>
                      {m.accountStatus === 'Active'
                        ? t.admin.merchantsPage.suspend
                        : t.admin.merchantsPage.reactivate}
                    </span>
                  </button>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.isSuspended
            ? language === 'ta'
              ? `${confirmTarget.name} கணக்கை மீண்டும் இயக்கவா?`
              : `Reactivate ${confirmTarget.name}?`
            : language === 'ta'
              ? `${confirmTarget?.name} கணக்கை இடைநீக்கவா?`
              : `Suspend ${confirmTarget?.name}?`
        }
        description={
          confirmTarget?.isSuspended
            ? language === 'ta'
              ? 'மீண்டும் இயக்குவதன் மூலம் புகார்கள் அளிக்கவும் எச்சரிக்கைகள் பெறவும் அனுமதி கிடைக்கும்.'
              : 'Reactivating this merchant restores their ability to submit fraud reports and receive neighbourhood alerts.'
            : language === 'ta'
              ? 'மதிப்பாய்வு முடியும் வரை புதிய புகார்கள் சமர்ப்பிப்பது தற்காலிகமாக நிறுத்தப்படும்.'
              : 'Suspending this merchant temporarily pauses report submissions pending review.'
        }
        confirmLabel={
          confirmTarget?.isSuspended
            ? t.admin.merchantsPage.reactivate
            : t.admin.merchantsPage.suspend
        }
        tone={confirmTarget?.isSuspended ? 'primary' : 'danger'}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => {
          if (confirmTarget) toggleMerchantSuspension(confirmTarget.id);
          setConfirmTarget(null);
        }}
      />
    </div>
  );
}

export function AdminAlertManagementView() {
  const { alertDrafts, updateAlertDraftStatus, language } = useApp();
  const t = getText(language);
  const [defaultRadius, setDefaultRadius] = useState('2');

  return (
    <div className="p-4 sm:p-6 max-w-5xl w-full mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold text-on-surface">
            {t.admin.alertsPage.title}
          </h2>
          <p className="text-sm text-text-secondary mt-1">
            {t.admin.alertsPage.sub}
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-on-surface">
          <span>{t.admin.alertsPage.defaultRadius}</span>
          <select
            value={defaultRadius}
            onChange={(e) => setDefaultRadius(e.target.value)}
            className="min-h-9 rounded border border-outline bg-surface-card px-2.5 py-1"
          >
            <option value="1">1 {language === 'ta' ? 'கி.மீ' : 'km'}</option>
            <option value="2">2 {language === 'ta' ? 'கி.மீ' : 'km'}</option>
            <option value="5">5 {language === 'ta' ? 'கி.மீ' : 'km'}</option>
          </select>
        </label>
      </div>

      <div className="flex flex-col gap-4">
        {alertDrafts.map((draft) => (
          <article
            key={draft.id}
            className="bg-surface-card border border-outline-variant rounded-md p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-primary">
                  {draft.id}
                </span>
                <span className="text-xs font-semibold text-text-secondary">
                  {draft.zone} · {draft.category} · {draft.windowLabel}
                </span>
              </div>
              <h3 className="font-title text-base font-semibold text-on-surface mt-1">
                {draft.title}
              </h3>
              <p className="text-sm text-text-secondary mt-1">{draft.summary}</p>
              <p className="text-xs font-mono text-primary mt-1.5">
                {t.admin.alertsPage.delivery} {draft.deliveryRate}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {draft.status === 'pending' ? (
                <>
                  <button
                    type="button"
                    onClick={() => updateAlertDraftStatus(draft.id, 'published')}
                    className="px-4 py-2 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-on-primary-container cursor-pointer"
                  >
                    {t.admin.alertsPage.approvePublish}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAlertDraftStatus(draft.id, 'dismissed')}
                    className="px-3 py-2 rounded border border-outline-variant text-xs font-semibold text-text-secondary hover:bg-surface-secondary cursor-pointer"
                  >
                    {t.admin.alertsPage.dismiss}
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded bg-safe-container text-on-safe-container text-xs font-semibold capitalize">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {draft.status}
                </span>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function AdminAuditLogsView() {
  const { auditLogs, language } = useApp();
  const t = getText(language);

  return (
    <div className="p-4 sm:p-6 max-w-6xl w-full mx-auto flex flex-col gap-5">
      <div>
        <h2 className="font-headline text-2xl font-bold text-on-surface">
          {t.admin.auditPage.title}
        </h2>
        <p className="text-sm text-text-secondary mt-1">
          {t.admin.auditPage.sub}
        </p>
      </div>

      <section className="bg-surface-card border border-outline-variant rounded-md shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-secondary border-b border-outline-variant">
            <tr>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.auditPage.colRef}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.auditPage.colTime}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.auditPage.colActor}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.auditPage.colAction}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.auditPage.colTarget}
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                {t.admin.auditPage.colDetails}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {auditLogs.map((log) => (
              <tr key={log.id} className="hover:bg-surface">
                <td className="px-4 py-3.5 font-mono text-xs text-text-secondary">
                  {log.id}
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-text-secondary tabular-nums whitespace-nowrap">
                  {log.timestamp}
                </td>
                <td className="px-4 py-3.5 text-sm font-medium text-on-surface">
                  {log.actor}
                </td>
                <td className="px-4 py-3.5 text-sm text-primary font-semibold">
                  {log.action}
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-on-surface">
                  {log.targetId}
                </td>
                <td className="px-4 py-3.5 text-sm text-text-secondary">
                  {log.details}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export function AdminSettingsView() {
  const { resetDemoData, pushToast, language } = useApp();
  const t = getText(language);
  const [radiusGeneralization, setRadiusGeneralization] = useState('300');
  const [mfaEnforced, setMfaEnforced] = useState(true);
  const [tamilEnabled, setTamilEnabled] = useState(true);

  return (
    <div className="p-4 sm:p-6 max-w-4xl w-full mx-auto flex flex-col gap-5">
      <div>
        <h2 className="font-headline text-2xl font-bold text-on-surface">
          {t.admin.settingsPage.title}
        </h2>
        <p className="text-sm text-text-secondary mt-1">
          {t.admin.settingsPage.sub}
        </p>
      </div>

      <div className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t.admin.settingsPage.privacyRadius}
            </span>
            <select
              value={radiusGeneralization}
              onChange={(e) => setRadiusGeneralization(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            >
              <option value="200">200 m Zone Grid</option>
              <option value="300">300 m Zone Grid (Default)</option>
              <option value="500">500 m Zone Grid</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t.admin.settingsPage.activeRole}
            </span>
            <select
              defaultValue="lead"
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            >
              <option value="lead">Lead Fraud Reviewer (Full Verification)</option>
              <option value="analyst">Trust Analyst (Advisory Only)</option>
              <option value="auditor">Compliance Auditor (Read-Only)</option>
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant">
          <label className="flex items-center gap-2.5 text-sm text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={mfaEnforced}
              onChange={(e) => setMfaEnforced(e.target.checked)}
              className="rounded text-primary"
            />
            <span>{t.admin.settingsPage.mfaOpt}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={tamilEnabled}
              onChange={(e) => setTamilEnabled(e.target.checked)}
              className="rounded text-primary"
            />
            <span>{t.admin.settingsPage.tamilOpt}</span>
          </label>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
          <button
            type="button"
            onClick={resetDemoData}
            className="text-xs font-semibold text-high-risk hover:underline cursor-pointer"
          >
            {t.admin.settingsPage.resetEnv}
          </button>

          <button
            type="button"
            onClick={() =>
              pushToast({
                title:
                  language === 'ta'
                    ? 'கணினி அமைப்புகள் சேமிக்கப்பட்டன'
                    : 'System configuration saved',
                description:
                  language === 'ta'
                    ? 'பாதுகாப்பு மற்றும் எச்சரிக்கை கொள்கைகள் புதுப்பிக்கப்பட்டன.'
                    : 'Security and alert policies updated.',
                variant: 'success',
              })
            }
            className="px-4 py-2 rounded bg-deep-navy text-on-deep-navy text-xs font-semibold cursor-pointer"
          >
            {t.admin.settingsPage.applyConfig}
          </button>
        </div>
      </div>
    </div>
  );
}
