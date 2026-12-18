import { useCallback, useState } from 'react';
import { BellRing, MapPin, ShieldCheck } from 'lucide-react';
import { merchantRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { AlertSeverityBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import type { AlertSeverity } from '@/types/domain';

export function NearbyAlertsPage() {
  const loader = useCallback(() => merchantRepository.getNearbyAlerts(), []);
  const { data, loading, error, reload } = useAsyncData(loader);
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');
  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>([]);

  if (loading) return <LoadingState label="Loading nearby hyperlocal alerts..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load alerts.'} onRetry={reload} />;
  }

  const filtered =
    severityFilter === 'all' ? data : data.filter((a) => a.severity === severityFilter);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">Nearby Alerts</h1>
          <p className="text-sm text-text-secondary">
            Verified and elevated neighbourhood advisories within your shop radius.
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-outline-variant bg-surface-card p-1 gap-1">
          {(['all', 'severe', 'elevated', 'advisory'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`px-3 py-1.5 rounded text-xs font-semibold capitalize transition-colors ${
                severityFilter === sev
                  ? 'bg-primary text-on-primary'
                  : 'text-text-secondary hover:text-on-surface'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No alerts match this severity"
          description="Try switching the filter to All to see active advisories in your neighbourhood."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {filtered.map((alert) => {
            const acknowledged = acknowledgedIds.includes(alert.id);
            return (
              <article
                key={alert.id}
                className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-high-risk-container text-on-high-risk-container flex items-center justify-center shrink-0">
                      <BellRing className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-on-surface">{alert.title}</h2>
                      <p className="text-xs text-text-secondary flex items-center gap-1.5 mt-0.5">
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {alert.zone} ({alert.distanceLabel}) · {alert.radiusMeters / 1000} km
                          radius · {alert.publishedAt}
                        </span>
                      </p>
                    </div>
                  </div>
                  <AlertSeverityBadge severity={alert.severity} />
                </div>

                <p className="text-sm text-text-secondary">{alert.body}</p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant text-xs">
                  <span className="font-mono text-text-secondary">
                    {alert.corroboratingReports} independent merchant reports · Expires{' '}
                    {alert.expiresAt}
                  </span>
                  <button
                    type="button"
                    disabled={acknowledged}
                    onClick={() => setAcknowledgedIds((prev) => [...prev, alert.id])}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold transition-colors ${
                      acknowledged
                        ? 'bg-safe-container text-on-safe-container'
                        : 'border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-secondary'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    {acknowledged ? 'Counter Alerted' : 'Mark Seen at Counter'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
