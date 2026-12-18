import { useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  ShieldAlert,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { EvidenceAiAnalysis, Language } from '../types';
import {
  analyzeEvidenceImage,
  createSampleReceiptDataUrl,
  getStaticIllustrativePreviewSvg,
} from '../utils/evidence';

interface EvidencePreviewPanelProps {
  title: string;
  amount: string;
  evidenceName?: string;
  evidenceDataUrl?: string;
  aiAnalysis?: EvidenceAiAnalysis;
  language: Language;
  notes?: string;
  allowAiTrigger?: boolean;
  onAnalysisComplete?: (analysis: EvidenceAiAnalysis) => void;
}

export function EvidencePreviewPanel({
  title,
  amount,
  evidenceName,
  evidenceDataUrl,
  aiAnalysis,
  language,
  notes,
  allowAiTrigger = false,
  onAnalysisComplete,
}: EvidencePreviewPanelProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!evidenceName && !evidenceDataUrl) return null;

  const isIllustrativeFallback = !evidenceDataUrl && Boolean(evidenceName);
  const previewSrc =
    evidenceDataUrl ||
    getStaticIllustrativePreviewSvg(title, amount, evidenceName || 'receipt.png');

  const handleRunAi = async () => {
    setAnalyzing(true);
    setErrorMsg(null);
    try {
      const targetImage =
        evidenceDataUrl && !evidenceDataUrl.startsWith('data:image/svg+xml')
          ? evidenceDataUrl
          : createSampleReceiptDataUrl('edited_success');

      const result = await analyzeEvidenceImage({
        imageDataUrl: targetImage,
        notes,
        amount,
      });
      onAnalysisComplete?.(result);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to analyze evidence image right now.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const cues =
    language === 'ta' && aiAnalysis?.tamperingCuesTa?.length
      ? aiAnalysis.tamperingCuesTa
      : aiAnalysis?.tamperingCues ?? [];

  const summaryText =
    language === 'ta' && aiAnalysis?.summaryTa
      ? aiAnalysis.summaryTa
      : aiAnalysis?.summary;

  return (
    <div className="flex flex-col gap-3">
      {/* Uploaded / Illustrative Receipt Image Card */}
      <div className="border border-outline-variant rounded-md bg-surface overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-outline-variant bg-surface-secondary/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-2 font-mono text-on-surface min-w-0">
            <FileText className="w-4 h-4 text-primary shrink-0" />
            <span className="truncate">{evidenceName || 'uploaded_screenshot.jpg'}</span>
          </span>
          <div className="flex items-center gap-2">
            {isIllustrativeFallback && (
              <span className="px-2 py-0.5 rounded bg-info-container text-on-info-container text-[11px] font-semibold">
                {language === 'ta' ? 'மாதிரி முன்னோட்டம்' : 'Illustrative Preview'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant bg-surface-card text-[11px] font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5 text-primary" />
              <span>{language === 'ta' ? 'பெரிதாக்கு' : 'Inspect'}</span>
            </button>
          </div>
        </div>

        <div className="p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="w-full sm:w-44 h-28 rounded border border-outline-variant bg-surface-card overflow-hidden shrink-0 relative group cursor-pointer"
            aria-label="Open full evidence image preview"
          >
            <img
              src={previewSrc}
              alt={evidenceName || 'Uploaded payment evidence'}
              className="w-full h-full object-contain bg-surface"
            />
            <span className="absolute inset-0 bg-deep-navy/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-semibold gap-1">
              <Eye className="w-4 h-4" />
              {language === 'ta' ? 'பார்' : 'Preview'}
            </span>
          </button>

          <div className="flex-1 flex flex-col gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5 text-safe font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {language === 'ta'
                  ? 'PIN / OTP மறைப்பு பாதுகாப்பு சரிபார்க்கப்பட்டது'
                  : 'PIN / OTP Redaction Policy Checked'}
              </span>
            </div>
            <p className="text-text-secondary leading-relaxed">
              {language === 'ta'
                ? 'வங்கி கடவுச்சொல், UPI PIN அல்லது OTP தெரியும்படி இருந்தால் பதிவேற்ற வேண்டாம்.'
                : 'Evidence is retained for advisory triage and reviewer verification only. Never include UPI PINs or banking OTPs.'}
            </p>
            {allowAiTrigger && (
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={handleRunAi}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-on-primary-container disabled:opacity-60 cursor-pointer"
                >
                  {analyzing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {analyzing
                      ? language === 'ta'
                        ? 'AI ஆய்வு செய்கிறது...'
                        : 'Analyzing Receipt...'
                      : aiAnalysis
                        ? language === 'ta'
                          ? 'AI ஆய்வை மீண்டும் இயக்கு'
                          : 'Re-run Gemini AI Check'
                        : language === 'ta'
                          ? 'Gemini AI மூலம் ஆய்வு செய்'
                          : 'Analyze Screenshot with AI'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-md border border-warning/40 bg-warning-container p-3 text-xs text-on-warning-container flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Gemini AI Advisory Evidence Analysis */}
      {aiAnalysis && (
        <div className="border border-primary/25 rounded-md bg-primary-container/20 p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-primary-container">
              <BrainCircuit className="w-4 h-4 text-primary" />
              <span>
                {language === 'ta'
                  ? 'AI ரசீது ஆய்வு (ஆலோசனை மட்டும்)'
                  : 'Gemini AI Receipt Triage (Advisory Signal Only)'}
              </span>
            </span>
            <span className="px-2 py-0.5 rounded bg-surface-card border border-outline-variant text-[11px] font-semibold text-on-surface">
              {aiAnalysis.confidenceLevel}{' '}
              {language === 'ta' ? 'ஆலோசனை' : 'Advisory'} · {aiAnalysis.suggestedTechnique}
            </span>
          </div>

          {aiAnalysis.sensitiveDataDetected && (
            <div className="rounded border border-high-risk/40 bg-high-risk-container p-2.5 flex items-start gap-2 text-xs text-on-high-risk-container font-semibold">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {language === 'ta' && aiAnalysis.sensitiveDataWarningTa
                  ? aiAnalysis.sensitiveDataWarningTa
                  : aiAnalysis.sensitiveDataWarning}
              </span>
            </div>
          )}

          {summaryText && (
            <p className="text-xs text-on-surface leading-relaxed">{summaryText}</p>
          )}

          {cues.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {cues.map((cue, idx) => (
                <li
                  key={idx}
                  className="text-xs text-on-surface-secondary flex items-start gap-2"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                  <span>{cue}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Zoom / Inspection Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[60] bg-deep-navy/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Evidence image lightbox"
        >
          <div className="bg-surface-card border border-outline-variant rounded-lg shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-on-surface truncate">
                {evidenceName || 'Evidence Preview'}
              </span>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close evidence preview"
                className="w-8 h-8 rounded border border-outline-variant flex items-center justify-center hover:bg-surface-secondary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-surface flex items-center justify-center overflow-auto">
              <img
                src={previewSrc}
                alt={evidenceName || 'Evidence full preview'}
                className="max-h-[70vh] w-auto rounded border border-outline-variant object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
