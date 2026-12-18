import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  ShieldAlert,
  Sparkles,
  Store,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ZONE_OPTIONS } from '../../data/seed';
import {
  getTechniqueLabel,
  getText,
  INCIDENT_TYPE_LABELS,
  SCAM_TECHNIQUES,
} from '../../i18n';
import { EvidenceAiAnalysis, FraudIncident, IncidentType } from '../../types';
import {
  analyzeEvidenceImage,
  createSampleReceiptDataUrl,
  readAndCompressEvidenceImage,
} from '../../utils/evidence';
import { EvidencePreviewPanel } from '../../components/EvidencePreviewPanel';

const INCIDENT_TYPES: IncidentType[] = [
  'fake_screenshot',
  'not_received',
  'suspicious_behaviour',
  'fake_confirmation',
  'other_suspicious',
];

export function ReportFraudWizard() {
  const {
    language,
    submitIncident,
    setMerchantPage,
    merchantProfile,
    pushToast,
    reportPrefill,
    setReportPrefill,
    isBrowserOnline,
    simulatedOffline,
    setSimulatedOffline,
  } = useApp();
  const t = getText(language);

  const [step, setStep] = useState<number>(1);
  const [incidentType, setIncidentType] = useState<IncidentType>('fake_screenshot');
  const [scamTechnique, setScamTechnique] = useState<string>(SCAM_TECHNIQUES[0]);
  const [date, setDate] = useState('2026-12-17');
  const [time, setTime] = useState('18:15');
  const [amount, setAmount] = useState('₹240');
  const [description, setDescription] = useState(
    'Customer showed a green payment screen for ₹240 and left quickly before SMS arrived.'
  );
  const [locationMode, setLocationMode] = useState<'shop' | 'current' | 'approximate'>(
    'shop'
  );
  const [selectedZone, setSelectedZone] = useState(ZONE_OPTIONS[0].name);
  const [evidenceName, setEvidenceName] = useState<string>('');
  const [evidenceDataUrl, setEvidenceDataUrl] = useState<string>('');
  const [aiAnalysis, setAiAnalysis] = useState<EvidenceAiAnalysis | undefined>(
    undefined
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [supportingInfo, setSupportingInfo] = useState('');
  const [safetyConfirmed, setSafetyConfirmed] = useState(true);
  const [submittedIncident, setSubmittedIncident] = useState<FraudIncident | null>(
    null
  );

  useEffect(() => {
    if (!reportPrefill) return;
    setSubmittedIncident(null);
    if (reportPrefill.type) {
      setIncidentType(reportPrefill.type);
    }
    if (reportPrefill.scamTechnique) {
      setScamTechnique(reportPrefill.scamTechnique);
    }
    if (reportPrefill.amount) {
      setAmount(reportPrefill.amount);
    }
    if (reportPrefill.description) {
      setDescription(reportPrefill.description);
    }
    setEvidenceName(reportPrefill.evidenceName || '');
    setEvidenceDataUrl(reportPrefill.evidenceDataUrl || '');
    setAiAnalysis(reportPrefill.aiEvidenceAnalysis);
    setStep(reportPrefill.evidenceDataUrl ? 4 : 2);
    setReportPrefill(null);
  }, [reportPrefill, setReportPrefill]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiError(null);
    setAiAnalysis(undefined);
    setEvidenceName(file.name);

    try {
      const compressedDataUrl = await readAndCompressEvidenceImage(file);
      setEvidenceDataUrl(compressedDataUrl);
    } catch (err: unknown) {
      setEvidenceDataUrl('');
      setAiError(
        err instanceof Error
          ? err.message
          : 'Could not generate preview for this file.'
      );
    }
  };

  const handleLoadSampleReceipt = () => {
    const sampleUrl = createSampleReceiptDataUrl('edited_success');
    setEvidenceName('sample_edited_upi_receipt.png');
    setEvidenceDataUrl(sampleUrl);
    setAiAnalysis(undefined);
    setAiError(null);
  };

  const handleAnalyzeEvidence = async () => {
    if (!evidenceDataUrl) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await analyzeEvidenceImage({
        imageDataUrl: evidenceDataUrl,
        notes: description,
        amount,
      });
      setAiAnalysis(result);
      pushToast({
        title:
          language === 'ta'
            ? 'AI ரசீது ஆய்வு முடிந்தது'
            : 'Gemini AI receipt triage complete',
        description:
          language === 'ta'
            ? `ஆலோசனை: ${getTechniqueLabel(result.suggestedTechnique, 'ta')}`
            : `Advisory signal: ${result.suggestedTechnique}`,
        variant: result.sensitiveDataDetected ? 'warning' : 'info',
      });
    } catch (err: unknown) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Unable to complete AI analysis right now.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAiSuggestion = () => {
    if (!aiAnalysis) return;
    setIncidentType(aiAnalysis.suggestedIncidentType);
    setScamTechnique(aiAnalysis.suggestedTechnique);
    pushToast({
      title:
        language === 'ta'
          ? 'AI பரிந்துரை புகாரில் சேர்க்கப்பட்டது'
          : 'AI classification applied to report',
      variant: 'success',
    });
  };

  const handleClearEvidence = () => {
    setEvidenceName('');
    setEvidenceDataUrl('');
    setAiAnalysis(undefined);
    setAiError(null);
  };

  const handleSubmit = () => {
    const combinedDesc = supportingInfo.trim()
      ? `${description.trim()} (Supporting info: ${supportingInfo.trim()})`
      : description.trim();
    const created = submitIncident({
      type: incidentType,
      scamTechnique,
      date,
      time,
      amount,
      description: combinedDesc,
      zone: selectedZone,
      evidenceName: evidenceName || undefined,
      evidenceDataUrl: evidenceDataUrl || undefined,
      aiEvidenceAnalysis: aiAnalysis,
    });
    setSubmittedIncident(created);
  };

  if (submittedIncident) {
    const isQueued = Boolean(submittedIncident.queuedOffline);
    return (
      <div className="p-4 sm:p-6 max-w-3xl w-full mx-auto flex flex-col gap-6">
        <div className="bg-surface-card border border-outline-variant rounded-md p-6 sm:p-8 shadow-sm flex flex-col items-start gap-4">
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center ${
              isQueued
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-safe-container text-on-safe-container'
            }`}
          >
            {isQueued ? (
              <CloudOff className="w-6 h-6" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            )}
          </div>
          <div>
            <span className="font-mono text-xs font-semibold text-primary bg-primary-container px-2.5 py-1 rounded">
              {submittedIncident.id}
            </span>
            <h1 className="font-headline text-2xl font-bold text-on-surface mt-2">
              {isQueued
                ? language === 'ta'
                  ? 'ஆஃப்லைன் வரிசையில் புகார் சேமிக்கப்பட்டது'
                  : 'Report saved in Offline Queue for auto-sync'
                : language === 'ta'
                ? 'உங்கள் புகார் மதிப்பாய்விற்காக சமர்ப்பிக்கப்பட்டது'
                : 'Your incident report has been submitted for review.'}
            </h1>
            <p className="text-sm text-text-secondary mt-1 leading-relaxed">
              {isQueued
                ? t.pwaOffline.offlineBannerNotice
                : language === 'ta'
                ? 'புகார் அளிப்பது குற்றத்தைத் தானாக உறுதிப்படுத்தாது. அருகிலுள்ள மண்டலத் தொகுப்புடன் இணைத்து மனித மதிப்பாய்விற்கு அனுப்பப்பட்டுள்ளது.'
                : 'Submitting a report initiates a review and does not automatically verify criminal activity. Your shop’s exact address remains private.'}
            </p>
          </div>

          <div className="w-full bg-surface-secondary rounded-md p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t.merchantSecondary.colType}
              </p>
              <p className="font-semibold text-on-surface mt-0.5">
                {INCIDENT_TYPE_LABELS[submittedIncident.type][language]}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t.admin.management.colLocation}
              </p>
              <p className="font-semibold text-on-surface mt-0.5">
                {submittedIncident.zone}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t.merchantSecondary.colStatus}
              </p>
              <p className="font-semibold text-on-warning-container mt-0.5">
                {isQueued
                  ? t.pwaOffline.offlineLabel
                  : language === 'ta'
                  ? 'மதிப்பாய்வில் உள்ளது'
                  : 'Under Review'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {isQueued && simulatedOffline && isBrowserOnline && (
              <button
                type="button"
                onClick={() => setSimulatedOffline(false)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded bg-deep-navy text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Wifi className="w-4 h-4" aria-hidden="true" />
                <span>{t.pwaOffline.goOnlineBtn}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMerchantPage('history')}
              className="px-5 py-2.5 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container cursor-pointer"
            >
              {language === 'ta' ? 'புகார் வரலாற்றில் பார்' : 'View in Incident History'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmittedIncident(null);
                handleClearEvidence();
                setStep(1);
              }}
              className="px-5 py-2.5 rounded border border-outline-variant bg-surface-card text-on-surface text-sm font-semibold hover:bg-surface-secondary cursor-pointer"
            >
              {language === 'ta' ? 'மற்றொரு புகார் அளி' : 'Report Another Incident'}
            </button>
            <button
              type="button"
              onClick={() => setMerchantPage('dashboard')}
              className="px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-on-surface cursor-pointer"
            >
              {language === 'ta' ? 'முகப்பிற்குத் திரும்பு' : 'Back to Dashboard'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl w-full mx-auto flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
          {t.report.title}
        </h1>
        <p className="text-sm text-text-secondary mt-1">{t.report.subtitle}</p>
      </div>

      {/* 5-Step Progress Indicator */}
      <nav
        aria-label="Report progress"
        className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm"
      >
        <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {t.report.steps.map((label, idx) => {
            const stepNum = idx + 1;
            const isCurrent = step === stepNum;
            const isDone = step > stepNum;
            return (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => setStep(stepNum)}
                  className={`w-full flex items-center gap-2 text-left text-xs font-semibold cursor-pointer ${
                    isCurrent
                      ? 'text-primary'
                      : isDone
                        ? 'text-safe'
                        : 'text-text-secondary'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs shrink-0 tabular-nums ${
                      isCurrent
                        ? 'bg-primary text-on-primary'
                        : isDone
                          ? 'bg-safe-container text-on-safe-container'
                          : 'bg-surface-secondary text-on-surface-secondary'
                    }`}
                  >
                    {stepNum}
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Security Warning Banner */}
      <div
        role="alert"
        className="bg-high-risk-container border border-high-risk/30 rounded-md p-4 flex items-start gap-3"
      >
        <ShieldAlert
          className="w-5 h-5 text-on-high-risk-container shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-semibold text-on-high-risk-container">
            {t.report.safetyTitle}
          </p>
          <p className="text-sm text-on-high-risk-container">{t.report.safetyBody}</p>
        </div>
      </div>

      {/* Step 1: Incident Type Selection */}
      {step === 1 && (
        <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-title text-lg font-semibold text-on-surface">
              {t.report.step1Title}
            </h2>
            <p className="text-sm text-text-secondary">{t.report.step1Sub}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {INCIDENT_TYPES.map((typeKey) => {
              const info = INCIDENT_TYPE_LABELS[typeKey];
              const active = incidentType === typeKey;
              return (
                <label
                  key={typeKey}
                  className={`rounded-md p-4 flex items-start gap-3 cursor-pointer transition-colors ${
                    active
                      ? 'border-2 border-primary bg-primary-container/30'
                      : 'border border-outline-variant hover:border-primary'
                  }`}
                >
                  <input
                    type="radio"
                    name="incident_type"
                    value={typeKey}
                    checked={active}
                    onChange={() => setIncidentType(typeKey)}
                    className="mt-1 text-primary focus:ring-primary shrink-0"
                  />
                  <div>
                    <p className="font-title text-base font-semibold text-on-surface">
                      {language === 'ta' ? info.ta : info.en}
                    </p>
                    <p className="text-sm text-text-secondary mt-0.5">
                      {language === 'ta' ? info.descTa : info.descEn}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex justify-end pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 min-h-[44px] rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container cursor-pointer"
            >
              <span>{t.report.toDetails}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Step 2: Incident Details */}
      {step === 2 && (
        <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-title text-lg font-semibold text-on-surface">
              {t.report.step2Title}
            </h2>
            <p className="text-sm text-text-secondary">{t.report.step2Sub}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                {t.report.dateLabel}
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded bg-surface-card border border-outline text-sm text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                {t.report.timeLabel}
              </span>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded bg-surface-card border border-outline text-sm text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                {t.report.amountLabel}
              </span>
              <input
                type="text"
                placeholder="e.g., ₹240"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded bg-surface-card border border-outline text-sm text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                {t.report.techniqueLabel}
              </span>
              <select
                value={scamTechnique}
                onChange={(e) => setScamTechnique(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded bg-surface-card border border-outline text-sm text-on-surface"
              >
                {SCAM_TECHNIQUES.map((tech) => (
                  <option key={tech} value={tech}>
                    {getTechniqueLabel(tech, language)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t.report.descLabel}
            </span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.report.descPlaceholder}
              className="px-3.5 py-2.5 rounded bg-surface-card border border-outline text-sm text-on-surface"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded border border-outline-variant text-sm font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t.report.back}</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 min-h-[44px] rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container cursor-pointer"
            >
              <span>{t.report.toLocation}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Step 3: Approximate Location */}
      {step === 3 && (
        <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-title text-lg font-semibold text-on-surface">
              {t.report.step3Title}
            </h2>
            <p className="text-sm text-text-secondary">{t.report.step3Sub}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => {
                setLocationMode('current');
                setSelectedZone('T. Nagar Market Zone');
              }}
              className={`p-3.5 rounded-md border text-left flex items-center gap-2.5 cursor-pointer ${
                locationMode === 'current'
                  ? 'border-2 border-primary bg-primary-container/30'
                  : 'border-outline-variant hover:border-primary'
              }`}
            >
              <Navigation className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-semibold text-on-surface">
                {t.report.locCurrent}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLocationMode('shop');
                setSelectedZone(`${merchantProfile.zone} Market Zone`);
              }}
              className={`p-3.5 rounded-md border text-left flex items-center gap-2.5 cursor-pointer ${
                locationMode === 'shop'
                  ? 'border-2 border-primary bg-primary-container/30'
                  : 'border-outline-variant hover:border-primary'
              }`}
            >
              <Store className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-semibold text-on-surface">
                {t.report.locShop}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLocationMode('approximate')}
              className={`p-3.5 rounded-md border text-left flex items-center gap-2.5 cursor-pointer ${
                locationMode === 'approximate'
                  ? 'border-2 border-primary bg-primary-container/30'
                  : 'border-outline-variant hover:border-primary'
              }`}
            >
              <MapPin className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-semibold text-on-surface">
                {t.report.locApprox}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ZONE_OPTIONS.map((z) => {
              const active = selectedZone === z.name;
              return (
                <button
                  key={z.name}
                  type="button"
                  onClick={() => setSelectedZone(z.name)}
                  className={`text-left rounded-md p-4 border flex items-start gap-3 transition-colors cursor-pointer ${
                    active
                      ? 'border-2 border-primary bg-primary-container/30'
                      : 'border-outline-variant hover:border-primary'
                  }`}
                >
                  <LocateFixed
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      active ? 'text-primary' : 'text-text-secondary'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-on-surface">{z.name}</p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {z.cityArea} · {z.distanceLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded border border-outline-variant text-sm font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t.report.back}</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 min-h-[44px] rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container cursor-pointer"
            >
              <span>{t.report.toEvidence}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Step 4: Evidence & Gemini AI Receipt Inspection */}
      {step === 4 && (
        <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-title text-lg font-semibold text-on-surface">
                {t.report.step4Title}
              </h2>
              <p className="text-sm text-text-secondary">{t.report.step4Sub}</p>
            </div>
            <button
              type="button"
              onClick={handleLoadSampleReceipt}
              className="px-3 py-1.5 rounded border border-outline-variant bg-surface-secondary text-xs font-semibold text-on-surface hover:border-primary cursor-pointer whitespace-nowrap"
            >
              {t.report.loadSampleBtn}
            </button>
          </div>

          {!evidenceDataUrl ? (
            <label className="border-2 border-dashed border-outline rounded-md p-6 flex flex-col items-center justify-center gap-2 text-center bg-surface hover:bg-surface-secondary/60 transition-colors cursor-pointer">
              <Upload className="w-7 h-7 text-primary" aria-hidden="true" />
              <span className="text-sm font-semibold text-on-surface">
                {evidenceName ? `Selected: ${evidenceName}` : t.report.uploadLabel}
              </span>
              <span className="text-xs text-text-secondary">{t.report.uploadHint}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          ) : (
            <div className="border border-outline-variant rounded-md bg-surface p-4 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="w-full sm:w-52 h-44 rounded border border-outline-variant bg-surface-card overflow-hidden shrink-0">
                  <img
                    src={evidenceDataUrl}
                    alt={evidenceName || 'Uploaded receipt preview'}
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="flex-1 flex flex-col gap-2.5 w-full">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-on-surface truncate">
                      {evidenceName}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearEvidence}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-high-risk hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.report.removeEvidence}</span>
                    </button>
                  </div>

                  <div className="rounded bg-warning-container/60 border border-warning/30 p-2.5 text-xs text-on-warning-container flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {language === 'ta'
                        ? 'படத்தில் UPI PIN, OTP அல்லது முழு வங்கி கணக்கு எண் தெரியவில்லை என்பதை உறுதிப்படுத்தவும்.'
                        : 'PIN / OTP Check: Verify no UPI PIN pad, SMS OTP, or full bank account number is visible before submitting.'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={handleAnalyzeEvidence}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-on-primary-container disabled:opacity-60 cursor-pointer"
                    >
                      {aiLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>
                        {aiLoading ? t.report.analyzingBtn : t.report.analyzeBtn}
                      </span>
                    </button>

                    <label className="px-3 py-2 rounded border border-outline-variant bg-surface-card text-xs font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer">
                      <span>{language === 'ta' ? 'படம் மாற்று' : 'Replace File'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {aiError && (
                <div
                  role="alert"
                  className="rounded border border-warning/40 bg-warning-container p-3 text-xs text-on-warning-container flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
              )}

              {aiAnalysis && (
                <div className="rounded-md border border-primary/30 bg-primary-container/20 p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-primary-container">
                      <BrainCircuit className="w-4 h-4 text-primary" />
                      <span>
                        {language === 'ta'
                          ? 'Gemini AI ரசீது ஆய்வு (ஆலோசனை மட்டும்)'
                          : 'Gemini AI Visual Triage (Advisory Signal Only)'}
                      </span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-card border border-outline-variant text-[11px] font-semibold text-on-surface">
                      {aiAnalysis.confidenceLevel} ·{' '}
                      {getTechniqueLabel(aiAnalysis.suggestedTechnique, language)}
                    </span>
                  </div>

                  {aiAnalysis.sensitiveDataDetected && (
                    <div className="rounded border border-high-risk bg-high-risk-container p-3 text-xs text-on-high-risk-container font-semibold flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {language === 'ta' && aiAnalysis.sensitiveDataWarningTa
                          ? aiAnalysis.sensitiveDataWarningTa
                          : aiAnalysis.sensitiveDataWarning}
                      </span>
                    </div>
                  )}

                  <p className="text-xs text-on-surface leading-relaxed">
                    {language === 'ta' && aiAnalysis.summaryTa
                      ? aiAnalysis.summaryTa
                      : aiAnalysis.summary}
                  </p>

                  <ul className="flex flex-col gap-1.5">
                    {(language === 'ta' && aiAnalysis.tamperingCuesTa.length
                      ? aiAnalysis.tamperingCuesTa
                      : aiAnalysis.tamperingCues
                    ).map((cue, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-on-surface-secondary flex items-start gap-2"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                        <span>{cue}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={handleApplyAiSuggestion}
                      className="px-3.5 py-1.5 rounded bg-deep-navy text-on-deep-navy text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      {t.report.applyAiBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t.report.supportingLabel}
            </span>
            <input
              type="text"
              placeholder={t.report.supportingPlaceholder}
              value={supportingInfo}
              onChange={(e) => setSupportingInfo(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            />
          </label>

          <label className="flex items-start gap-2.5 text-sm text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={safetyConfirmed}
              onChange={(e) => setSafetyConfirmed(e.target.checked)}
              className="mt-1 rounded text-primary focus:ring-primary"
            />
            <span>{t.report.safetyConfirm}</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded border border-outline-variant text-sm font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t.report.back}</span>
            </button>
            <button
              type="button"
              disabled={!safetyConfirmed}
              onClick={() => setStep(5)}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 min-h-[44px] rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container disabled:opacity-50 cursor-pointer"
            >
              <span>{t.report.toReview}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Step 5: Review & Submit */}
      {step === 5 && (
        <section className="bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-title text-lg font-semibold text-on-surface">
              {t.report.step5Title}
            </h2>
            <p className="text-sm text-text-secondary">{t.report.step5Sub}</p>
          </div>

          <div className="bg-surface border border-outline-variant rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t.merchantSecondary.shopName}
              </p>
              <p className="font-semibold text-on-surface mt-0.5">
                {merchantProfile.shopName}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t.report.techniqueLabel}
              </p>
              <p className="font-semibold text-on-surface mt-0.5">
                {INCIDENT_TYPE_LABELS[incidentType][language]} ·{' '}
                {getTechniqueLabel(scamTechnique, language)}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t.report.dateLabel}
              </p>
              <p className="font-semibold text-on-surface tabular-nums mt-0.5">
                {date} · {time}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t.report.amountLabel}
              </p>
              <p className="font-semibold text-on-surface tabular-nums mt-0.5">
                {amount || (language === 'ta' ? 'குறிப்பிடவில்லை' : 'Not specified')}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t.admin.management.colLocation}
              </p>
              <p className="font-semibold text-on-surface mt-0.5">{selectedZone}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t.merchantSecondary.colEvidence}
              </p>
              <p className="font-mono text-xs text-on-surface mt-0.5">
                {evidenceName || (language === 'ta' ? 'இணைப்பு இல்லை' : 'No attachment')}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold text-text-secondary">
                {t.report.descLabel}
              </p>
              <p className="text-on-surface mt-0.5">{description}</p>
            </div>
          </div>

          {(evidenceDataUrl || evidenceName) && (
            <EvidencePreviewPanel
              title={INCIDENT_TYPE_LABELS[incidentType][language]}
              amount={amount}
              evidenceName={evidenceName}
              evidenceDataUrl={evidenceDataUrl}
              aiAnalysis={aiAnalysis}
              language={language}
              notes={description}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setStep(4)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded border border-outline-variant text-sm font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t.report.back}</span>
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded bg-high-risk text-on-high-risk text-sm font-semibold shadow-sm hover:bg-on-high-risk-container cursor-pointer"
            >
              <span>{t.report.submitReport}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
