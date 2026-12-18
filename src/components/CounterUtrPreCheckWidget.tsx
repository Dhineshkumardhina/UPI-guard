import React, { useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  BrainCircuit,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  ImagePlus,
  Loader2,
  Lock,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getTechniqueLabel, getText } from '../i18n';
import { EvidenceAiAnalysis, ReportDraftPrefill } from '../types';
import {
  analyzeEvidenceImage,
  createSampleReceiptDataUrl,
  readAndCompressEvidenceImage,
} from '../utils/evidence';
import {
  evaluateCounterPreCheck,
  getVerdictLabel,
  inspectScreenshotSanity,
  loadUtrHistory,
  saveUtrHistory,
  ScreenshotSanitySignal,
  UtrCheckRecord,
  UtrPreCheckResult,
} from '../utils/utrPreCheck';

export function CounterUtrPreCheckWidget({
  compact = false,
  targetPortal = 'merchant',
  onClose,
  onMobileEscalate,
}: {
  compact?: boolean;
  targetPortal?: 'merchant' | 'mobile';
  onClose?: () => void;
  onMobileEscalate?: (prefill: ReportDraftPrefill) => void;
}) {
  const { language, merchantProfile, incidents, startReportFromPreCheck, pushToast } =
    useApp();
  const t = getText(language);

  const [utr, setUtr] = useState('');
  const [amount, setAmount] = useState('₹240');
  const [pspApp, setPspApp] = useState<'gpay' | 'phonepe' | 'paytm' | 'bhim'>('gpay');
  const [soundboxHeard, setSoundboxHeard] = useState(true);
  const [payeeMatched, setPayeeMatched] = useState(true);

  const [evidenceName, setEvidenceName] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [screenshotSanity, setScreenshotSanity] = useState<ScreenshotSanitySignal | null>(
    null
  );
  const [aiAnalysis, setAiAnalysis] = useState<EvidenceAiAnalysis | undefined>(
    undefined
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const [history, setHistory] = useState<UtrCheckRecord[]>(() => loadUtrHistory());
  const [result, setResult] = useState<UtrPreCheckResult | null>(null);
  const [activeSessionUtr, setActiveSessionUtr] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const reportedDescriptions = useMemo(
    () => incidents.map((i) => `${i.title} ${i.description}`),
    [incidents]
  );

  const normalizedDigits = utr.trim().replace(/\s+/g, '');
  const digitCount = /^\d+$/.test(normalizedDigits) ? normalizedDigits.length : 0;

  const runEvaluation = (opts?: {
    overrideUtr?: string;
    overrideSoundbox?: boolean;
    overridePayee?: boolean;
    overrideSanity?: ScreenshotSanitySignal | null;
    overrideAi?: EvidenceAiAnalysis;
    recordHistory?: boolean;
    sessionUtr?: string;
  }) => {
    const targetUtr = opts?.overrideUtr ?? utr;
    const sb = opts?.overrideSoundbox ?? soundboxHeard;
    const pm = opts?.overridePayee ?? payeeMatched;
    const sanity =
      opts && 'overrideSanity' in opts ? opts.overrideSanity : screenshotSanity;
    const ai = opts && 'overrideAi' in opts ? opts.overrideAi : aiAnalysis;
    const currentActive =
      opts?.sessionUtr !== undefined ? opts.sessionUtr : activeSessionUtr;

    const evaluated = evaluateCounterPreCheck({
      utr: targetUtr,
      amount,
      pspApp,
      soundboxHeard: sb,
      payeeNameMatched: pm,
      history,
      activeSessionUtr: currentActive,
      reportedDescriptions,
      screenshotSanity: sanity,
      aiAnalysis: ai,
    });
    setResult(evaluated);

    if (evaluated.normalizedUtr) {
      setActiveSessionUtr(evaluated.normalizedUtr);
    }

    if ((opts?.recordHistory ?? true) && evaluated.normalizedUtr) {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const record: UtrCheckRecord = {
        id: `CHK-${Date.now().toString().slice(-4)}`,
        utr: evaluated.normalizedUtr,
        amount: amount.trim() || '—',
        pspApp,
        verdict: evaluated.verdict,
        checkedAt: stamp,
        checkedAtMs: Date.now(),
      };
      const next = [record, ...history.filter((h) => h.utr !== record.utr)].slice(
        0,
        5
      );
      setHistory(next);
      saveUtrHistory(next);
    }
  };

  const handleUtrInputChange = (raw: string) => {
    const cleaned = raw.replace(/\s+/g, '');
    setUtr(cleaned);
    // Clear active session lock when user switches to a different UTR string
    if (cleaned.toUpperCase() !== activeSessionUtr) {
      setActiveSessionUtr('');
    }
    if (/^\d{12}$/.test(cleaned)) {
      runEvaluation({ overrideUtr: cleaned, sessionUtr: '' });
    }
  };

  const handlePasteUtr = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const match12 = text.match(/\b\d{12}\b/);
      const candidate = (match12 ? match12[0] : text.trim()).slice(0, 24);
      if (candidate) {
        setUtr(candidate);
        setActiveSessionUtr('');
        runEvaluation({ overrideUtr: candidate, sessionUtr: '' });
      }
    } catch {
      pushToast({
        title:
          language === 'ta'
            ? 'UTR எண்ணை உள்ளீட்டுப் பெட்டியில் ஒட்டவும் (Ctrl+V)'
            : 'Use Ctrl+V inside the UTR field to paste',
        variant: 'info',
      });
    }
  };

  const processScreenshotDataUrl = async (fileName: string, dataUrl: string) => {
    setEvidenceName(fileName);
    setEvidenceUrl(dataUrl);
    setAiAnalysis(undefined);
    try {
      const sanity = await inspectScreenshotSanity(dataUrl);
      setScreenshotSanity(sanity);
      runEvaluation({
        overrideSanity: sanity,
        overrideAi: undefined,
        recordHistory: Boolean(utr.trim()),
      });
    } catch {
      setScreenshotSanity(null);
    }
  };

  const handleScreenshotFile = async (file: File) => {
    try {
      const url = await readAndCompressEvidenceImage(file);
      await processScreenshotDataUrl(file.name, url);
    } catch {
      pushToast({
        title:
          language === 'ta'
            ? 'படத்தைப் படிக்க முடியவில்லை'
            : 'Unable to read screenshot',
        variant: 'error',
      });
    }
  };

  const handleUploadScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleScreenshotFile(file);
    e.target.value = '';
  };

  const handleWidgetPaste = async (e: React.ClipboardEvent<HTMLElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await handleScreenshotFile(file);
  };

  const handleTestSampleReceipt = async () => {
    const sampleUrl = createSampleReceiptDataUrl('edited_success');
    const sampleUtr = '435218904312';
    setUtr(sampleUtr);
    setSoundboxHeard(false);
    setPayeeMatched(true);
    setActiveSessionUtr('');
    setEvidenceName('sample_edited_upi_receipt.png');
    setEvidenceUrl(sampleUrl);
    setAiAnalysis(undefined);
    try {
      const sanity = await inspectScreenshotSanity(sampleUrl);
      setScreenshotSanity(sanity);
      runEvaluation({
        overrideUtr: sampleUtr,
        overrideSoundbox: false,
        overridePayee: true,
        overrideSanity: sanity,
        overrideAi: undefined,
        sessionUtr: '',
      });
    } catch {
      runEvaluation({
        overrideUtr: sampleUtr,
        overrideSoundbox: false,
        overridePayee: true,
        sessionUtr: '',
      });
    }
  };

  const handleClearScreenshot = () => {
    setEvidenceName('');
    setEvidenceUrl('');
    setScreenshotSanity(null);
    setAiAnalysis(undefined);
    if (result) {
      runEvaluation({
        overrideSanity: null,
        overrideAi: undefined,
        recordHistory: false,
      });
    }
  };

  const handleAiScan = async () => {
    if (!evidenceUrl) return;
    setAiLoading(true);
    try {
      const analysis = await analyzeEvidenceImage({
        imageDataUrl: evidenceUrl,
        notes: `Counter pre-check UTR ${utr || 'not entered'} for ${amount}`,
        amount,
      });
      setAiAnalysis(analysis);
      runEvaluation({
        overrideAi: analysis,
        recordHistory: Boolean(utr.trim()),
      });
      pushToast({
        title:
          language === 'ta'
            ? 'கவுண்டர் ஸ்கிரீன்ஷாட் ஆய்வு முடிந்தது'
            : 'Counter receipt check complete',
        description: getTechniqueLabel(analysis.suggestedTechnique, language),
        variant: analysis.confidenceLevel === 'High' ? 'warning' : 'info',
      });
    } catch {
      pushToast({
        title:
          language === 'ta'
            ? 'AI ஆய்வு இப்போது கிடைக்கவில்லை — உள்ளூர் சோதனை செயலில் உள்ளது'
            : 'AI deep scan unavailable — instant local receipt check active',
        variant: 'info',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleEscalate = () => {
    const prefill: ReportDraftPrefill = {
      type:
        aiAnalysis?.suggestedIncidentType ??
        (result?.isDuplicate ? 'fake_screenshot' : 'not_received'),
      scamTechnique:
        aiAnalysis?.suggestedTechnique ??
        (result?.isDuplicate
          ? 'Edited UPI Success Screen'
          : 'Pending Transaction Claim'),
      amount,
      description: `Counter pre-check flagged ${pspApp.toUpperCase()} payment (${amount}${
        result?.normalizedUtr ? `, UTR: ${result.normalizedUtr}` : ''
      }). ${result?.reasonsEn[0] ?? ''}`.trim(),
      evidenceName: evidenceName || undefined,
      evidenceDataUrl: evidenceUrl || undefined,
      aiEvidenceAnalysis: aiAnalysis,
    };

    if (targetPortal === 'mobile' && onMobileEscalate) {
      onMobileEscalate(prefill);
    } else {
      startReportFromPreCheck(prefill, targetPortal);
    }
    if (onClose) onClose();
  };

  const verdictStyle =
    result?.verdict === 'safe_to_handover'
      ? {
          box: 'border-safe/40 bg-safe-container/60 text-on-safe-container',
          Icon: CheckCircle2,
        }
      : result?.verdict === 'hold_and_verify'
        ? {
            box: 'border-warning/40 bg-warning-container/60 text-on-warning-container',
            Icon: Clock,
          }
        : {
            box: 'border-high-risk/50 bg-high-risk-container text-on-high-risk-container',
            Icon: ShieldAlert,
          };

  return (
    <section
      aria-label={t.counterPreCheck.title}
      onPaste={handleWidgetPaste}
      className={`bg-surface-card border border-outline-variant rounded-md shadow-sm flex flex-col gap-4 ${
        compact ? 'p-4 rounded-xl' : 'p-5 sm:p-6'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ScanLine className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <h2
              className={`font-title font-semibold text-on-surface ${
                compact ? 'text-base' : 'text-lg'
              }`}
            >
              {t.counterPreCheck.title}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
            {t.counterPreCheck.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const randomTail = String(Math.floor(100000 + Math.random() * 899999));
              const valid = `635128${randomTail}`;
              setUtr(valid);
              setSoundboxHeard(true);
              setPayeeMatched(true);
              setActiveSessionUtr('');
              runEvaluation({
                overrideUtr: valid,
                overrideSoundbox: true,
                overridePayee: true,
                sessionUtr: '',
              });
            }}
            className="px-3 py-1.5 rounded border border-outline-variant bg-surface text-xs font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
          >
            {t.counterPreCheck.sampleValidBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              const scamUtr = '435218904312';
              setUtr(scamUtr);
              setSoundboxHeard(false);
              setPayeeMatched(true);
              setActiveSessionUtr('');
              runEvaluation({
                overrideUtr: scamUtr,
                overrideSoundbox: false,
                overridePayee: true,
                sessionUtr: '',
              });
            }}
            className="px-3 py-1.5 rounded border border-high-risk/40 bg-high-risk-container/50 text-xs font-semibold text-on-high-risk-container hover:bg-high-risk-container cursor-pointer whitespace-nowrap"
          >
            {t.counterPreCheck.sampleDuplicateBtn}
          </button>
          <button
            type="button"
            onClick={handleTestSampleReceipt}
            className="px-3 py-1.5 rounded border border-warning/40 bg-warning-container/60 text-xs font-semibold text-on-warning-container hover:bg-warning-container cursor-pointer whitespace-nowrap"
          >
            {t.counterPreCheck.testSampleReceiptBtn}
          </button>
        </div>
      </div>

      {/* Main 2-Column Workspace on Desktop, Single Column on Mobile/Compact */}
      <div
        className={`grid grid-cols-1 ${
          compact ? 'gap-4' : 'lg:grid-cols-12 gap-5 items-start'
        }`}
      >
        {/* Left: UTR + Amount + PSP + Counter Toggles */}
        <div className={`${compact ? '' : 'lg:col-span-7'} flex flex-col gap-3.5`}>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`utr-input-${targetPortal}`}
                  className="text-xs font-semibold text-on-surface"
                >
                  {t.counterPreCheck.utrLabel}
                </label>
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    digitCount === 12
                      ? 'text-safe font-semibold'
                      : 'text-text-secondary'
                  }`}
                >
                  {digitCount > 0
                    ? `${digitCount}/12 ${t.counterPreCheck.digitsUnit}`
                    : '12'}
                </span>
              </div>
              <div className="flex items-stretch gap-1.5">
                <input
                  id={`utr-input-${targetPortal}`}
                  type="text"
                  inputMode="numeric"
                  value={utr}
                  onChange={(e) => handleUtrInputChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      runEvaluation();
                    }
                  }}
                  placeholder={t.counterPreCheck.utrPlaceholder}
                  className="min-w-0 flex-1 min-h-[44px] px-3 py-2 rounded border border-outline bg-surface text-sm font-mono tabular-nums text-on-surface focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handlePasteUtr}
                  title={t.counterPreCheck.pasteUtrBtn}
                  className="px-3 min-h-[44px] rounded border border-outline-variant bg-surface text-xs font-semibold text-on-surface hover:bg-surface-secondary inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-primary" />
                  <span>{t.counterPreCheck.pasteUtrBtn}</span>
                </button>
              </div>
            </div>

            <label className="sm:col-span-3 flex flex-col gap-1">
              <span className="text-xs font-semibold text-on-surface">
                {t.counterPreCheck.amountLabel}
              </span>
              <input
                type="text"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface text-sm font-mono tabular-nums text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3 flex flex-col gap-1">
              <span className="text-xs font-semibold text-on-surface">
                {t.counterPreCheck.pspLabel}
              </span>
              <select
                value={pspApp}
                onChange={(e) => {
                  const nextApp = e.target.value as 'gpay' | 'phonepe' | 'paytm' | 'bhim';
                  setPspApp(nextApp);
                }}
                className="min-h-[44px] px-2.5 py-2 rounded border border-outline bg-surface text-sm text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="gpay">GPay</option>
                <option value="phonepe">PhonePe</option>
                <option value="paytm">Paytm</option>
                <option value="bhim">BHIM</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-start gap-2.5 p-3 rounded border border-outline-variant bg-surface text-xs text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={soundboxHeard}
                onChange={(e) => {
                  const next = e.target.checked;
                  setSoundboxHeard(next);
                  if (result || utr.trim()) {
                    runEvaluation({
                      overrideSoundbox: next,
                      recordHistory: false,
                    });
                  }
                }}
                className="mt-0.5 rounded text-primary"
              />
              <span className="leading-snug font-medium">
                {t.counterPreCheck.soundboxCheck}
              </span>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded border border-outline-variant bg-surface text-xs text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={payeeMatched}
                onChange={(e) => {
                  const next = e.target.checked;
                  setPayeeMatched(next);
                  if (result || utr.trim()) {
                    runEvaluation({
                      overridePayee: next,
                      recordHistory: false,
                    });
                  }
                }}
                className="mt-0.5 rounded text-primary"
              />
              <span className="leading-snug font-medium">
                {t.counterPreCheck.payeeCheck} ({merchantProfile.shopName})
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
            <span className="text-xs text-text-secondary">
              {t.counterPreCheck.instantAutoHint}
            </span>
            <button
              type="button"
              onClick={() => runEvaluation({ sessionUtr: '' })}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{t.counterPreCheck.checkUtrBtn}</span>
            </button>
          </div>
        </div>

        {/* Right: Screenshot Sanity Dropzone & Preview */}
        <div className={`${compact ? '' : 'lg:col-span-5'} flex flex-col gap-2.5`}>
          <span className="text-xs font-semibold text-on-surface">
            {t.counterPreCheck.screenshotSanityHeader}
          </span>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadScreenshot}
            className="sr-only"
          />

          {!evidenceUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setIsDraggingOver(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) await handleScreenshotFile(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-md border border-dashed p-4 min-h-[124px] flex flex-col items-center justify-center text-center gap-2 cursor-pointer transition-colors ${
                isDraggingOver
                  ? 'border-primary bg-primary-container/30'
                  : 'border-outline bg-surface hover:bg-surface-secondary'
              }`}
            >
              <ImagePlus className="w-6 h-6 text-primary" aria-hidden="true" />
              <p className="text-xs font-medium text-on-surface max-w-[260px]">
                {t.counterPreCheck.dropzonePrompt}
              </p>
            </div>
          ) : (
            <div className="rounded-md border border-outline-variant bg-surface p-3 flex flex-col gap-2.5">
              <div className="flex items-start gap-3">
                <img
                  src={evidenceUrl}
                  alt={evidenceName || 'Customer UPI screenshot preview'}
                  className="w-16 h-20 object-cover rounded border border-outline-variant bg-surface-card shrink-0"
                />
                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-on-surface truncate">
                      {evidenceName}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearScreenshot}
                      className="text-[11px] font-semibold text-high-risk hover:underline cursor-pointer shrink-0"
                    >
                      {t.counterPreCheck.clearScreenshotBtn}
                    </button>
                  </div>
                  {screenshotSanity && (
                    <p className="text-[11px] text-text-secondary leading-snug">
                      {language === 'ta'
                        ? screenshotSanity.reasonsTa[0]
                        : screenshotSanity.reasonsEn[0]}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleAiScan}
                    className="mt-1 w-fit inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-primary/40 bg-primary-container/50 text-on-primary-container text-[11px] font-semibold hover:bg-primary-container cursor-pointer disabled:opacity-60"
                  >
                    {aiLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <BrainCircuit className="w-3 h-3" />
                    )}
                    <span>{t.counterPreCheck.aiDeepScanBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Verdict */}
      {result && (
        <div className={`rounded-md border p-4 flex flex-col gap-2.5 ${verdictStyle.box}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <verdictStyle.Icon className="w-5 h-5 shrink-0" />
              <span className="font-title text-sm font-bold">
                {getVerdictLabel(result.verdict, language)}
              </span>
            </div>
            <span className="font-mono text-xs font-bold tabular-nums">
              {result.score} / 100
            </span>
          </div>

          <ul className="text-xs space-y-1 list-disc pl-4">
            {(language === 'ta' ? result.reasonsTa : result.reasonsEn).map((r) => (
              <li key={r} className="leading-relaxed">
                {r}
              </li>
            ))}
          </ul>

          {result.verdict !== 'safe_to_handover' && (
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                {t.counterPreCheck.neverPinReminder}
              </span>
              <button
                type="button"
                onClick={handleEscalate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-high-risk text-white text-xs font-semibold hover:bg-on-high-risk-container cursor-pointer whitespace-nowrap"
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                <span>{t.counterPreCheck.escalateBtn}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Recent UTR Checks */}
      {history.length > 0 && (
        <div className="pt-2 border-t border-outline-variant flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-text-secondary">
            <span className="font-semibold">{t.counterPreCheck.recentTitle}</span>
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                saveUtrHistory([]);
              }}
              className="inline-flex items-center gap-1 text-text-muted hover:text-high-risk cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>{t.counterPreCheck.clearHistory}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setUtr(item.utr);
                  setAmount(item.amount);
                  setPspApp(item.pspApp);
                  setActiveSessionUtr('');
                  runEvaluation({
                    overrideUtr: item.utr,
                    recordHistory: false,
                    sessionUtr: '',
                  });
                }}
                className="px-2.5 py-1 rounded border border-outline-variant bg-surface text-[11px] font-mono text-on-surface hover:bg-surface-secondary cursor-pointer tabular-nums"
              >
                {item.utr} · {item.amount} ·{' '}
                {item.verdict === 'safe_to_handover'
                  ? 'OK'
                  : item.verdict === 'hold_and_verify'
                    ? 'HOLD'
                    : 'RISK'}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function CounterUtrPreCheckModal({
  open,
  onClose,
  targetPortal = 'merchant',
  onMobileEscalate,
}: {
  open: boolean;
  onClose: () => void;
  targetPortal?: 'merchant' | 'mobile';
  onMobileEscalate?: (prefill: ReportDraftPrefill) => void;
}) {
  const { language } = useApp();
  const t = getText(language);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.counterPreCheck.title}
      className="fixed inset-0 z-50 bg-deep-navy/60 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-surface-card rounded-lg border border-outline-variant shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between gap-3 bg-surface-card shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ScanLine className="w-5 h-5 text-primary shrink-0" />
            <h2 className="font-title text-base font-semibold text-on-surface truncate">
              {t.counterPreCheck.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded border border-outline-variant flex items-center justify-center text-text-secondary hover:bg-surface-secondary cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto">
          <CounterUtrPreCheckWidget
            compact
            targetPortal={targetPortal}
            onClose={onClose}
            onMobileEscalate={onMobileEscalate}
          />
        </div>
      </div>
    </div>
  );
}
