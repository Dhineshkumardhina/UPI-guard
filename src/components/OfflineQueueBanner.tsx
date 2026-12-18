import { CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getText } from '../i18n';

export function OfflineQueueBanner({ compact = false }: { compact?: boolean }) {
  const {
    language,
    effectiveOnline,
    isBrowserOnline,
    simulatedOffline,
    setSimulatedOffline,
    offlineReportQueue,
    syncOfflineQueue,
  } = useApp();

  const t = getText(language);
  const queuedCount = offlineReportQueue.length;

  // Hide completely when online and nothing queued (unless simulated offline)
  if (effectiveOnline && queuedCount === 0) {
    return null;
  }

  const queueMessage =
    queuedCount === 1
      ? t.pwaOffline.queuedBannerSingle
      : t.pwaOffline.queuedBannerPlural.replace('{count}', String(queuedCount));

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        compact ? 'mx-3 mt-2 rounded-xl p-3' : 'mx-4 sm:mx-6 mt-4 max-w-7xl w-auto rounded-md p-3.5'
      } border border-warning/50 bg-warning-container text-on-warning-container flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <CloudOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs leading-snug min-w-0">
          <p className="font-semibold">
            {t.pwaOffline.queuedBannerTitle} ·{' '}
            <span>{effectiveOnline ? t.pwaOffline.onlineLabel : t.pwaOffline.offlineLabel}</span>
          </p>
          <p className="mt-0.5 opacity-90">
            {queuedCount > 0 ? queueMessage : t.pwaOffline.offlineBannerNotice}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {simulatedOffline && isBrowserOnline && (
          <button
            type="button"
            onClick={() => setSimulatedOffline(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.pwaOffline.goOnlineBtn}</span>
          </button>
        )}

        {queuedCount > 0 && effectiveOnline && (
          <button
            type="button"
            onClick={syncOfflineQueue}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-on-primary-container cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.pwaOffline.syncNowBtn}</span>
          </button>
        )}
      </div>
    </div>
  );
}
