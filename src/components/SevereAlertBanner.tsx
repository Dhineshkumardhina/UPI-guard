import {
  CheckCircle2,
  Radio,
  RotateCcw,
  ShieldAlert,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getTechniqueLabel, getText, INCIDENT_TYPE_LABELS } from '../i18n';

export function SevereAlertBanner({
  compact = false,
  onInspect,
}: {
  compact?: boolean;
  onInspect?: (incidentId: string) => void;
}) {
  const {
    language,
    incidents,
    activeSevereAlert,
    isSimulatedPushAlert,
    activeSpeechTranscript,
    isAudioPlaying,
    stopActiveAudio,
    triggerAudioAlertForIncident,
    corroborateIncident,
    dismissSevereAlert,
    setSelectedIncidentId,
  } = useApp();

  if (!activeSevereAlert) return null;

  const liveIncident =
    incidents.find((i) => i.id === activeSevereAlert.id) ?? activeSevereAlert;

  const t = getText(language);
  const typeLabel = INCIDENT_TYPE_LABELS[liveIncident.type][language];

  const handleInspect = () => {
    if (onInspect) {
      onInspect(liveIncident.id);
    } else {
      setSelectedIncidentId(liveIncident.id);
    }
  };

  if (compact) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="mx-3 mt-2 rounded-xl bg-high-risk text-white p-3 shadow-md flex flex-col gap-2 shrink-0"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1 min-w-0">
            {isSimulatedPushAlert && (
              <span className="inline-flex items-center gap-1 self-start px-1.5 py-0.5 rounded bg-deep-navy/85 text-[9px] font-bold tracking-wide uppercase">
                <Radio className="w-2.5 h-2.5 shrink-0" />
                <span>{t.audioAlerts.simulatedPushTag}</span>
              </span>
            )}
            <div className="flex items-center gap-1.5 min-w-0">
              <Volume2
                className={`w-4 h-4 shrink-0 ${isAudioPlaying ? 'animate-pulse' : ''}`}
              />
              <span className="text-[10px] font-bold tracking-wide uppercase truncate">
                {t.audioAlerts.bannerTitle}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissSevereAlert}
            aria-label="Dismiss severe alert"
            className="text-white/80 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs leading-snug">
          <p className="font-semibold">
            {liveIncident.id} · {typeLabel} ({liveIncident.amount})
          </p>
          <p className="text-white/90 text-[11px] mt-0.5">
            {liveIncident.zone} · {liveIncident.distanceLabel} · {t.audioAlerts.pushChannelMeta}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isAudioPlaying ? (
            <button
              type="button"
              onClick={stopActiveAudio}
              className="flex-1 min-w-[110px] py-1.5 px-2.5 rounded bg-white text-high-risk text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <VolumeX className="w-3.5 h-3.5" />
              <span>{t.audioAlerts.stopBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => triggerAudioAlertForIncident(liveIncident)}
              className="flex-1 min-w-[110px] py-1.5 px-2.5 rounded bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t.audioAlerts.replayBtn}</span>
            </button>
          )}
          <button
            type="button"
            disabled={liveIncident.corroboratedByShop}
            onClick={() => corroborateIncident(liveIncident.id)}
            className={`py-1.5 px-2.5 rounded text-[11px] font-semibold inline-flex items-center gap-1 ${
              liveIncident.corroboratedByShop
                ? 'bg-safe text-white cursor-default'
                : 'bg-white text-deep-navy hover:bg-surface cursor-pointer'
            }`}
          >
            {liveIncident.corroboratedByShop ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : (
              <ThumbsUp className="w-3 h-3" />
            )}
            <span>
              {liveIncident.corroboratedByShop
                ? t.merchantSecondary.corroborated
                : t.audioAlerts.corroborateBonusBtn}
            </span>
          </button>
          <button
            type="button"
            onClick={handleInspect}
            className="py-1.5 px-2.5 rounded bg-deep-navy text-white text-[11px] font-semibold cursor-pointer"
          >
            {t.audioAlerts.inspectBtn}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="mx-4 sm:mx-6 mt-4 max-w-7xl w-auto rounded-md border border-high-risk bg-high-risk-container text-on-high-risk-container shadow-md overflow-hidden lg:sticky lg:top-[69px] lg:z-20"
    >
      <div className="bg-high-risk text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span className="text-xs font-bold tracking-wide">
            {t.audioAlerts.bannerTitle}
          </span>
          {isSimulatedPushAlert && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-deep-navy text-white text-[10px] font-bold tracking-wide uppercase">
              <Radio className="w-3 h-3 shrink-0" />
              <span>{t.audioAlerts.simulatedPushTag}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/20 text-[11px] font-semibold">
            <Volume2
              className={`w-3.5 h-3.5 ${isAudioPlaying ? 'animate-pulse' : ''}`}
            />
            <span>
              {isAudioPlaying
                ? t.audioAlerts.playingLabel
                : t.audioAlerts.standbyLabel}
            </span>
          </span>
          <span className="hidden sm:inline text-[11px] text-white/90">
            {t.audioAlerts.pushChannelMeta}
          </span>
        </div>

        <button
          type="button"
          onClick={dismissSevereAlert}
          aria-label="Dismiss severe alert"
          className="text-white/85 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-on-high-risk-container">
            <span className="font-mono text-xs bg-white/70 px-2 py-0.5 rounded">
              {liveIncident.id}
            </span>
            <span>{typeLabel}</span>
            <span>·</span>
            <span className="tabular-nums">{liveIncident.amount}</span>
            <span>·</span>
            <span className="text-xs font-medium">
              {liveIncident.zone} ({liveIncident.distanceLabel}) ·{' '}
              {getTechniqueLabel(liveIncident.scamTechnique, language)}
            </span>
          </div>

          {activeSpeechTranscript && (
            <p className="text-xs text-on-high-risk-container/90 leading-relaxed">
              <strong className="mr-1">{t.audioAlerts.voicePreviewLabel}</strong>
              {activeSpeechTranscript}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAudioPlaying ? (
            <button
              type="button"
              onClick={stopActiveAudio}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-high-risk text-white text-xs font-semibold hover:bg-on-high-risk-container cursor-pointer whitespace-nowrap"
            >
              <VolumeX className="w-4 h-4" />
              <span>{t.audioAlerts.stopBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => triggerAudioAlertForIncident(liveIncident)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-high-risk/40 bg-white text-on-high-risk-container text-xs font-semibold hover:bg-surface cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.audioAlerts.replayBtn}</span>
            </button>
          )}

          <button
            type="button"
            disabled={liveIncident.corroboratedByShop}
            onClick={() => corroborateIncident(liveIncident.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded border text-xs font-semibold whitespace-nowrap ${
              liveIncident.corroboratedByShop
                ? 'border-safe/40 bg-safe-container text-on-safe-container cursor-default'
                : 'border-high-risk/40 bg-white text-on-high-risk-container hover:bg-surface cursor-pointer'
            }`}
          >
            {liveIncident.corroboratedByShop ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <ThumbsUp className="w-3.5 h-3.5" />
            )}
            <span>
              {liveIncident.corroboratedByShop
                ? t.merchantSecondary.corroborated
                : t.audioAlerts.corroborateBonusBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={handleInspect}
            className="px-3.5 py-2 rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {t.audioAlerts.inspectBtn}
          </button>
        </div>
      </div>
    </div>
  );
}

