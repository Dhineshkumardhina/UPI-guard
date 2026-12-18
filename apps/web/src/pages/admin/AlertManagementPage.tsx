import { useCallback } from 'react';
import { Megaphone, Radio } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { adminRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { AlertSeverityBadge, AlertStatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';

export function AlertManagementPage() {
  const { adminSession } = useAuth();
  const loader = useCallback(() => adminRepository.getAlerts(), []);
  const { data, loading, error, reload, setData } = useAsyncData(loader);

  if (loading) return <LoadingState label="Loading community alert queue..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load alerts.'} onRetry={reload} />;
  }

  const handlePublish = async (id: string) => {
    const updated = await adminRepository.publishAlert(id, adminSession?.fullName ?? 'Admin');
    setData(updated);
  };

  const handleRetract = async (id: string) => {
    const updated = await adminRepository.retractAlert(id, adminSession?.fullName ?? 'Admin');
    setData(updated);
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">Alert Management</h1>
        <p className="text-sm text-text-secondary">
          Review Predictive Alert Engine drafts, authorize hyperlocal FCM broadcasts, or retract
          active advisories.
        </p>
      </div>

      {data.length === 0 ? (
        <EmptyState
          title="No alert drafts or active broadcasts"
          description="Predictive Alert Engine drafts will appear here when zone thresholds are crossed."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {data.map((alert) => (
            <article
              key={alert.id}
              className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-on-surface">{alert.title}</h2>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {alert.zone} · {alert.radiusMeters / 1000} km radius ·{' '}
                      {alert.corroboratingReports} corroborating reports
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <AlertSeverityBadge severity={alert.severity} />
                  <AlertStatusBadge status={alert.status} />
                </div>
              </div>

              <p className="text-sm text-text-secondary">{alert.body}</p>

              <div className="pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-mono text-text-secondary flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-primary" />
                  {alert.deliveryRate ?? 'Awaiting reviewer sign-off'} · {alert.publishedAt}
                </span>
                <div className="flex items-center gap-2">
                  {alert.status === 'draft' ? (
                    <button
                      type="button"
                      onClick={() => handlePublish(alert.id)}
                      className="px-4 py-1.5 rounded-lg bg-primary text-on-primary font-semibold hover:bg-on-primary-container"
                    >
                      Approve &amp; Publish Broadcast
                    </button>
                  ) : null}
                  {alert.status === 'published' ? (
                    <button
                      type="button"
                      onClick={() => handleRetract(alert.id)}
                      className="px-4 py-1.5 rounded-lg border border-high-risk/40 text-high-risk font-semibold hover:bg-high-risk-container"
                    >
                      Retract Alert
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
