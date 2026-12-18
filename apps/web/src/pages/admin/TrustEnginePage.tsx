import { useCallback } from 'react';
import { ShieldCheck } from 'lucide-react';
import { adminRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { IncidentStatusBadge, PillBadge } from '@/components/ui/StatusBadge';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';

export function TrustEnginePage() {
  const loader = useCallback(() => adminRepository.getAllIncidents(), []);
  const { data, loading, error, reload } = useAsyncData(loader);

  if (loading) return <LoadingState label="Loading Trust & Verification Engine telemetry..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load trust engine metrics.'} onRetry={reload} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">Trust &amp; Verification Engine</h1>
          <p className="text-sm text-text-secondary">
            Engine C explainable confidence scoring weights, anti-brigading gates, and model
            readiness status.
          </p>
        </div>
        <PillBadge tone="safe" icon={<ShieldCheck className="w-3.5 h-3.5" />}>
          Model: trust-rules-v1.0 (XGBoost Gated)
        </PillBadge>
      </div>

      {/* Scoring Weight Breakdown */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            title: 'Reporter Trust Weight',
            weight: '35%',
            detail: 'Historical verified vs. unsubstantiated ratio; new accounts capped at 0.5x.',
          },
          {
            title: 'Cluster Convergence Weight',
            weight: '40%',
            detail: 'Independent distinct merchants within 1.5–2 km & 72h PostGIS window.',
          },
          {
            title: 'Evidence Quality Weight',
            weight: '25%',
            detail: 'Screened screenshot cues, UTR hash match, and non-quarantined attachment.',
          },
        ].map((factor) => (
          <article
            key={factor.title}
            className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col gap-2"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-on-surface">{factor.title}</h2>
              <span className="font-mono text-base font-bold text-primary">{factor.weight}</span>
            </div>
            <p className="text-xs text-text-secondary">{factor.detail}</p>
          </article>
        ))}
      </section>

      <section className="bg-surface-card border border-outline-variant rounded-xl shadow-sm overflow-x-auto">
        <div className="p-5 border-b border-outline-variant">
          <h2 className="text-base font-semibold text-on-surface">
            Recent Confidence Evaluations (`report_confidence`)
          </h2>
        </div>
        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-surface-secondary border-b border-outline-variant">
            <tr>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                Incident ID
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">Score</th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">Band</th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                Independent Reports
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                Current Gate Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {data.map((inc) => (
              <tr key={inc.id} className="hover:bg-surface">
                <td className="px-4 py-3.5 font-mono text-xs font-semibold text-on-surface">
                  {inc.referenceCode}
                </td>
                <td className="px-4 py-3.5 font-mono font-bold text-primary">
                  {inc.confidenceScore} / 100
                </td>
                <td className="px-4 py-3.5 capitalize font-semibold">{inc.confidenceBand}</td>
                <td className="px-4 py-3.5 font-mono text-xs">{inc.corroborationCount} shops</td>
                <td className="px-4 py-3.5">
                  <IncidentStatusBadge status={inc.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
