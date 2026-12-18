import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileDown,
  MapPin,
  ShieldAlert,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getText, INCIDENT_TYPE_LABELS } from '../i18n';
import { EvidencePreviewPanel } from './EvidencePreviewPanel';
import { PoliceReportExportModal } from './PoliceReportExportModal';
import { StatusBadge } from './StatusBadge';

export function IncidentDetailModal({
  mode = 'merchant',
}: {
  mode?: 'merchant' | 'admin';
}) {
  const {
    incidents,
    selectedIncidentId,
    setSelectedIncidentId,
    language,
    corroborateIncident,
    updateIncidentStatus,
    attachIncidentAiAnalysis,
  } = useApp();

  const [exportOpen, setExportOpen] = useState(false);

  const incident = incidents.find((i) => i.id === selectedIncidentId);
  if (!incident) return null;

  const t = getText(language);
  const typeInfo = INCIDENT_TYPE_LABELS[incident.type];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-deep-navy/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="incident-modal-title"
    >
      <div className="bg-surface-card border border-outline-variant rounded-lg shadow-xl max-w-xl w-full overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-semibold text-primary bg-primary-container px-2.5 py-1 rounded whitespace-nowrap">
              {incident.id}
            </span>
            <StatusBadge status={incident.status} language={language} />
          </div>
          <button
            type="button"
            onClick={() => setSelectedIncidentId(null)}
            aria-label="Close incident details"
            className="w-9 h-9 rounded border border-outline-variant flex items-center justify-center text-text-secondary hover:bg-surface-secondary hover:text-on-surface cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex flex-col gap-5">
          <div>
            <h2
              id="incident-modal-title"
              className="font-title text-xl font-semibold text-on-surface"
            >
              {language === 'ta' ? typeInfo.ta : incident.title}
            </h2>
            <p className="text-sm text-text-secondary mt-1">
              {incident.zone} · {incident.distanceLabel} · {incident.timeAgoLabel}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-surface-secondary rounded-md p-3">
              <p className="text-xs font-semibold text-text-secondary">
                {language === 'ta' ? 'அறிக்கை எண்ணிக்கை' : 'Supporting Reports'}
              </p>
              <p className="text-lg font-bold text-on-surface tabular-nums mt-0.5">
                {incident.reportsCount}
              </p>
            </div>
            <div className="bg-surface-secondary rounded-md p-3">
              <p className="text-xs font-semibold text-text-secondary">
                {language === 'ta' ? 'தொகை' : 'Reported Amount'}
              </p>
              <p className="text-lg font-bold text-on-surface tabular-nums mt-0.5">
                {incident.amount}
              </p>
            </div>
            <div className="bg-surface-secondary rounded-md p-3 col-span-2 sm:col-span-1">
              <p className="text-xs font-semibold text-text-secondary">
                {language === 'ta' ? 'நம்பகத்தன்மை' : 'Advisory Confidence'}
              </p>
              <p className="text-lg font-bold text-on-surface mt-0.5">
                {incident.confidenceLabel}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-text-secondary mb-1.5">
              {language === 'ta' ? 'சம்பவ விவரம்' : 'Incident Summary'}
            </h3>
            <p className="text-sm text-on-surface leading-relaxed bg-surface border border-outline-variant rounded-md p-3.5">
              {incident.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-primary" />
              {incident.cityArea}{' '}
              {language === 'ta'
                ? '(தோராயமான ~300 மீ மண்டலம்)'
                : '(Approximate ~300 m zone)'}
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-primary" />
              {incident.date} · {incident.time}
            </span>
          </div>

          {(incident.evidenceName || incident.evidenceDataUrl) && (
            <div>
              <h3 className="text-xs font-semibold text-text-secondary mb-2">
                {language === 'ta'
                  ? 'சமர்ப்பிக்கப்பட்ட ஆதார முன்னோட்டம்'
                  : 'Submitted Evidence Preview'}
              </h3>
              <EvidencePreviewPanel
                title={incident.title}
                amount={incident.amount}
                evidenceName={incident.evidenceName}
                evidenceDataUrl={incident.evidenceDataUrl}
                aiAnalysis={incident.aiEvidenceAnalysis}
                language={language}
                notes={incident.description}
                allowAiTrigger={mode === 'admin'}
                onAnalysisComplete={(analysis) =>
                  attachIncidentAiAnalysis(incident.id, analysis)
                }
              />
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold text-text-secondary mb-2">
              {language === 'ta'
                ? 'நுண்ணறிவு மற்றும் சரிபார்ப்பு குறிப்புகள்'
                : 'Intelligence & Verification Signals (Advisory)'}
            </h3>
            <ul className="flex flex-col gap-2">
              {incident.advisoryNotes.map((note, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-sm text-on-surface-secondary"
                >
                  <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-outline-variant bg-surface flex flex-wrap items-center justify-between gap-3">
          {mode === 'merchant' ? (
            <>
              <div className="flex items-center gap-2 text-xs text-text-secondary">
                <ShieldAlert className="w-4 h-4 text-warning shrink-0" />
                <span>
                  {language === 'ta'
                    ? 'வங்கி செயலியில் உறுதி செய்த பின் பொருளை வழங்கவும்'
                    : 'Confirm bank credit before completing orders'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {incident.status === 'verified' && (
                  <button
                    type="button"
                    onClick={() => setExportOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-deep-navy text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>{t.policeExport.btnExportSingle}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={incident.corroboratedByShop}
                  onClick={() => corroborateIncident(incident.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    incident.corroboratedByShop
                      ? 'bg-safe-container text-on-safe-container cursor-default'
                      : 'bg-primary text-on-primary hover:bg-on-primary-container'
                  }`}
                >
                  <ThumbsUp className="w-4 h-4" />
                  <span>
                    {incident.corroboratedByShop
                      ? language === 'ta'
                        ? 'உறுதி செய்யப்பட்டது'
                        : 'Corroborated by Shop'
                      : language === 'ta'
                        ? 'என் கடையிலும் நடந்தது'
                        : 'I Saw This Too'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-xs text-text-secondary">
                {language === 'ta'
                  ? 'மனித சரிபார்ப்பு நிலை · வணிகர் எச்சரிக்கைகளில் புதுப்பிக்கப்படும்'
                  : 'Human review gate · Updates sync to merchant alerts'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {incident.status === 'verified' && (
                  <button
                    type="button"
                    onClick={() => setExportOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>{t.policeExport.btnExportSingle}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    updateIncidentStatus(
                      incident.id,
                      'verified',
                      'Verified by Reviewer A. Kavitha'
                    );
                    setSelectedIncidentId(null);
                  }}
                  className="px-3.5 py-2 rounded bg-high-risk text-on-high-risk text-xs font-semibold hover:bg-on-high-risk-container cursor-pointer whitespace-nowrap"
                >
                  {language === 'ta' ? 'உறுதிப்படுத்தப்பட்டதாகக் குறி' : 'Mark Verified Incident'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateIncidentStatus(
                      incident.id,
                      'under_review',
                      'Kept under review by A. Kavitha'
                    );
                    setSelectedIncidentId(null);
                  }}
                  className="px-3.5 py-2 rounded bg-warning-container text-on-warning-container text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  {language === 'ta' ? 'மதிப்பாய்வில்' : 'Under Review'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateIncidentStatus(
                      incident.id,
                      'flagged',
                      'Flagged as duplicate or insufficient evidence'
                    );
                    setSelectedIncidentId(null);
                  }}
                  className="px-3.5 py-2 rounded border border-outline bg-surface-card text-on-surface text-xs font-semibold hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
                >
                  {language === 'ta' ? 'புகாரைக் கொடியிடு' : 'Flag Report'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <PoliceReportExportModal
        open={exportOpen}
        incidents={[incident]}
        mode={mode}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
