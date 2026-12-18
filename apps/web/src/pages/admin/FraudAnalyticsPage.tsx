import { useCallback } from 'react';
import { adminRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { PillBadge } from '@/components/ui/StatusBadge';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';

export function FraudAnalyticsPage() {
  const loader = useCallback(() => adminRepository.getAnalytics(), []);
  const { data, loading, error, reload } = useAsyncData(loader);

  if (loading) return <LoadingState label="Loading aggregated fraud analytics..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load analytics.'} onRetry={reload} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">Fraud Analytics</h1>
          <p className="text-sm text-text-secondary">
            Aggregated scam technique trends and district risk density (k-anonymity ≥ 5 enforced).
          </p>
        </div>
        <PillBadge tone="info">{data.periodLabel}</PillBadge>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-text-secondary">Total Incidents (30d)</p>
          <p className="text-3xl font-bold text-on-surface tabular-nums mt-1">
            {data.totalIncidents}
          </p>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-text-secondary">Verification Rate</p>
          <p className="text-3xl font-bold text-primary tabular-nums mt-1">
            {data.verifiedRatePct}%
          </p>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-text-secondary">Median Time-to-Review</p>
          <p className="text-3xl font-bold text-safe tabular-nums mt-1">
            {data.medianReviewMinutes} min
          </p>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-text-secondary">Active Geospatial Clusters</p>
          <p className="text-3xl font-bold text-warning tabular-nums mt-1">
            {data.activeClusters}
          </p>
        </article>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
          <h2 className="text-base font-semibold text-on-surface">Scam Technique Distribution</h2>
          <div className="flex flex-col gap-3.5">
            {data.techniqueBreakdown.map((item) => (
              <div key={item.label} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-on-surface">{item.label}</span>
                  <span className="font-mono text-text-secondary">
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-secondary overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
          <h2 className="text-base font-semibold text-on-surface">District &amp; Zone Breakdown</h2>
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-surface-secondary border-b border-outline-variant">
              <tr>
                <th className="px-3 py-2.5 text-xs font-semibold text-on-surface-secondary">
                  District / Zone
                </th>
                <th className="px-3 py-2.5 text-xs font-semibold text-on-surface-secondary">
                  Reports
                </th>
                <th className="px-3 py-2.5 text-xs font-semibold text-on-surface-secondary">
                  Risk
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {data.districtBreakdown.map((row) => (
                <tr key={row.zone}>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-on-surface">{row.district}</div>
                    <div className="text-xs text-text-secondary">{row.zone}</div>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">{row.count}</td>
                  <td className="px-3 py-3">
                    <PillBadge
                      tone={
                        row.risk === 'high'
                          ? 'high-risk'
                          : row.risk === 'medium'
                            ? 'warning'
                            : 'safe'
                      }
                    >
                      {row.risk}
                    </PillBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
