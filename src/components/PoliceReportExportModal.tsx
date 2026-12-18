import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  FileDown,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getText, INCIDENT_TYPE_LABELS } from '../i18n';
import { FraudIncident } from '../types';
import {
  exportVerifiedPolicePdf,
  suggestPoliceStation,
} from '../utils/policePdf';

interface PoliceReportExportModalProps {
  open: boolean;
  incidents: FraudIncident[];
  mode: 'admin' | 'merchant';
  onClose: () => void;
}

export function PoliceReportExportModal({
  open,
  incidents,
  mode,
  onClose,
}: PoliceReportExportModalProps) {
  const { language, merchantProfile, logPolicePdfExport, pushToast } = useApp();
  const t = getText(language);

  const verifiedList = incidents.filter((i) => i.status === 'verified');
  const primaryZone = verifiedList[0]?.zone ?? merchantProfile.zone;
  const suggested = suggestPoliceStation(primaryZone);

  const [stationName, setStationName] = useState(suggested.stationName);
  const [jurisdiction, setJurisdiction] = useState(suggested.jurisdiction);
  const [officerAttention, setOfficerAttention] = useState(
    'The Station House Officer (SHO) / Cyber Crime Desk'
  );
  const [stationRefNumber, setStationRefNumber] = useState('');
  const [preparedBy, setPreparedBy] = useState(
    mode === 'admin'
      ? 'A. Kavitha (Admin Reviewer)'
      : `${merchantProfile.fullName} (${merchantProfile.shopName})`
  );
  const [includeEvidenceThumbnail, setIncludeEvidenceThumbnail] = useState(true);
  const [includeAiAndAudit, setIncludeAiAndAudit] = useState(true);
  const [includeMerchantContact, setIncludeMerchantContact] = useState(
    mode === 'merchant'
  );
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    if (!open) return;
    const next = suggestPoliceStation(verifiedList[0]?.zone ?? merchantProfile.zone);
    setStationName(next.stationName);
    setJurisdiction(next.jurisdiction);
    setPreparedBy(
      mode === 'admin'
        ? 'A. Kavitha (Admin Reviewer)'
        : `${merchantProfile.fullName} (${merchantProfile.shopName})`
    );
    setIncludeMerchantContact(mode === 'merchant');
  }, [open, mode, merchantProfile.fullName, merchantProfile.shopName, merchantProfile.zone, verifiedList.length]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifiedList.length === 0) return;

    setIsGenerating(true);
    try {
      const result = await exportVerifiedPolicePdf({
        incidents: verifiedList,
        merchantProfile,
        metadata: {
          stationName: stationName.trim() || suggested.stationName,
          jurisdiction: jurisdiction.trim() || suggested.jurisdiction,
          officerAttention:
            officerAttention.trim() || 'Station House Officer (SHO)',
          stationRefNumber: stationRefNumber.trim(),
          preparedBy: preparedBy.trim() || 'Authorized Reviewer',
          includeEvidenceThumbnail,
          includeAiAndAudit,
          includeMerchantContact,
        },
      });

      logPolicePdfExport({
        documentRef: result.documentRef,
        incidentIds: verifiedList.map((i) => i.id),
        stationName: stationName.trim() || suggested.stationName,
        preparedBy: preparedBy.trim() || 'Authorized Reviewer',
      });
      onClose();
    } catch (err: unknown) {
      pushToast({
        title: language === 'ta' ? 'PDF உருவாக்க முடியவில்லை' : 'PDF export failed',
        description:
          err instanceof Error ? err.message : 'Unable to generate PDF summary.',
        variant: 'error',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-deep-navy/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="police-export-title"
    >
      <div className="bg-surface-card border border-outline-variant rounded-lg shadow-xl max-w-xl w-full overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-deep-navy text-white flex items-start justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-high-risk text-white text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.policeExport.verifiedBadge}</span>
            </span>
            <h2
              id="police-export-title"
              className="font-title text-lg font-semibold mt-2"
            >
              {t.policeExport.modalTitle}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {t.policeExport.modalSub}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close police export dialog"
            className="w-8 h-8 rounded border border-slate-600 flex items-center justify-center text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {verifiedList.length === 0 ? (
          <div className="p-6 flex flex-col gap-4">
            <div className="bg-warning-container border border-warning/30 rounded-md p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-on-warning-container shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-on-warning-container">
                  {t.policeExport.noVerifiedTitle}
                </p>
                <p className="text-xs text-on-warning-container/90 mt-1">
                  {t.policeExport.noVerifiedDesc}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded border border-outline bg-surface text-xs font-semibold text-on-surface cursor-pointer"
              >
                {language === 'ta' ? 'மூடு' : 'Close'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex flex-col gap-4">
            {/* Included Verified Incidents Preview */}
            <div className="bg-surface-secondary border border-outline-variant rounded-md p-3.5 flex flex-col gap-2">
              <p className="text-xs font-semibold text-on-surface">
                {language === 'ta'
                  ? `சேர்க்கப்படும் உறுதிப்படுத்தப்பட்ட புகார்கள் (${verifiedList.length})`
                  : `Included Verified Incidents (${verifiedList.length})`}
              </p>
              <div className="flex flex-col gap-1.5 max-h-28 overflow-y-auto">
                {verifiedList.map((inc) => (
                  <div
                    key={inc.id}
                    className="flex items-center justify-between gap-2 text-xs bg-surface-card border border-outline-variant rounded px-2.5 py-1.5"
                  >
                    <span className="truncate">
                      <strong className="font-mono text-primary mr-1.5">{inc.id}</strong>
                      <span className="text-on-surface">
                        {INCIDENT_TYPE_LABELS[inc.type][language]}
                      </span>
                      <span className="text-text-secondary"> · {inc.zone}</span>
                    </span>
                    <span className="font-mono font-semibold text-on-surface tabular-nums shrink-0">
                      {inc.amount}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-xs font-semibold text-on-surface">
                  {t.policeExport.stationLabel}
                </span>
                <input
                  type="text"
                  required
                  value={stationName}
                  onChange={(e) => setStationName(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-xs font-semibold text-on-surface">
                  {t.policeExport.jurisdictionLabel}
                </span>
                <input
                  type="text"
                  required
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  {t.policeExport.officerLabel}
                </span>
                <input
                  type="text"
                  value={officerAttention}
                  onChange={(e) => setOfficerAttention(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded border border-outline bg-surface-card text-xs text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  {t.policeExport.refLabel}
                </span>
                <input
                  type="text"
                  placeholder={t.policeExport.refPlaceholder}
                  value={stationRefNumber}
                  onChange={(e) => setStationRefNumber(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded border border-outline bg-surface-card text-xs text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-xs font-semibold text-on-surface">
                  {t.policeExport.preparedByLabel}
                </span>
                <input
                  type="text"
                  required
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
              <label className="flex items-start gap-2.5 text-xs text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeEvidenceThumbnail}
                  onChange={(e) => setIncludeEvidenceThumbnail(e.target.checked)}
                  className="mt-0.5 rounded text-primary focus:ring-primary"
                />
                <span>{t.policeExport.optEvidence}</span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAiAndAudit}
                  onChange={(e) => setIncludeAiAndAudit(e.target.checked)}
                  className="mt-0.5 rounded text-primary focus:ring-primary"
                />
                <span>{t.policeExport.optAiAudit}</span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeMerchantContact}
                  onChange={(e) => setIncludeMerchantContact(e.target.checked)}
                  className="mt-0.5 rounded text-primary focus:ring-primary"
                />
                <span>{t.policeExport.optContact}</span>
              </label>
            </div>

            <div className="bg-surface-secondary rounded p-3 flex items-start gap-2 text-xs text-text-secondary">
              <Lock className="w-4 h-4 text-safe shrink-0 mt-0.5" />
              <span>{t.policeExport.privacyFoot}</span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded border border-outline bg-surface text-xs font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer"
              >
                {language === 'ta' ? 'ரத்து செய்' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={isGenerating}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>
                  {isGenerating
                    ? t.policeExport.generating
                    : t.policeExport.downloadBtn}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
