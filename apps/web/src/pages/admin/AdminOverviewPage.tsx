import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Megaphone, Network, ShieldCheck } from 'lucide-react';
import { adminRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { IncidentStatusBadge, PillBadge } from '@/components/ui/StatusBadge';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';

export function AdminOverviewPage() {
  const loader = useCallback(() => adminRepository.getOverviewData(), []);
  const { data, loading, error, reload } = useAsyncData(loader);

  if (loading) return <LoadingState label="Loading admin operations overview..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load admin overview.'} onRetry={reload} />;
  }

  const awaitingReview = data.incidents.filter((i) => i.status === 'under_review').length;
  const verifiedCount = data.incidents.filter((i) => i.status === 'verified').length;
  const activeAlerts = data.alerts.filter((a) => a.status === 'published').length;
  const flaggedCount = data.incidents.filter((i) => i.status === 'flagged').length;

  return (
    <div className="flex flex-col gap-6">
      {/* 6 Summary Cards (Exact Stitch Admin Overview parity) */}
      <section
        aria-label="Admin Metrics"
        className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch"
      >
        <article className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm flex flex-col justify-between gap-1">
          <span className="text-xs font-medium text-text-secondary">Registered Merchants</span>
          <span className="text-2xl font-semibold text-on-surface tabular-nums">
            {data.merchants.length}
          </span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm flex flex-col justify-between gap-1">
          <span className="text-xs font-medium text-text-secondary">Reported Incidents</span>
          <span className="text-2xl font-semibold text-on-surface tabular-nums">
            {data.incidents.length}
          </span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm flex flex-col justify-between gap-1">
          <span className="text-xs font-medium text-text-secondary">Awaiting Review</span>
          <span className="text-2xl font-semibold text-on-warning-container tabular-nums">
            {awaitingReview}
          </span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm flex flex-col justify-between gap-1">
          <span className="text-xs font-medium text-text-secondary">Verified Incidents</span>
          <span className="text-2xl font-semibold text-high-risk tabular-nums">
            {verifiedCount}
          </span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm flex flex-col justify-between gap-1">
          <span className="text-xs font-medium text-text-secondary">Active Alerts</span>
          <span className="text-2xl font-semibold text-primary tabular-nums">{activeAlerts}</span>
        </article>
        <article className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm flex flex-col justify-between gap-1">
          <span className="text-xs font-medium text-text-secondary">Flagged Reports</span>
          <span className="text-2xl font-semibold text-text-secondary tabular-nums">
            {flaggedCount}
          </span>
        </article>
      </section>

      {/* Four Core Intelligence Engines (Exact Stitch parity) */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-on-surface">
            Four Core Intelligence Engines (Advisory Decision-Support)
          </h2>
          <span className="text-xs font-medium text-text-secondary">
            Advisory signals support human review
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          <article className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-base font-semibold text-on-surface">
                <Brain className="w-5 h-5 text-primary" aria-hidden="true" />
                <span>Behaviour Intelligence Engine</span>
              </span>
              <PillBadge tone="primary">Advisory</PillBadge>
            </div>
            <p className="text-sm text-text-secondary">
              Classifies reported scam techniques (altered screenshot, rushed exit) and flags
              accidental PIN/OTP credential exposure for immediate quarantine.
            </p>
            <div className="bg-surface-secondary rounded-lg p-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-on-surface">
                Evidence Status: Metadata &amp; PII Screened
              </span>
              <span className="font-mono text-primary">Engine A · Active</span>
            </div>
          </article>

          <article className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-base font-semibold text-on-surface">
                <Network className="w-5 h-5 text-primary" aria-hidden="true" />
                <span>Geospatial Correlation Engine</span>
              </span>
              <PillBadge tone="warning">Cluster Detected</PillBadge>
            </div>
            <p className="text-sm text-text-secondary">
              Links nearby reports within a 1.5 km zone and 3-hour window using PostGIS without
              exposing exact shop coordinates.
            </p>
            <div className="bg-surface-secondary rounded-lg p-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-on-surface">
                T. Nagar Cluster · 3 Related Reports
              </span>
              <span className="font-mono text-on-surface-secondary">Window: 2h 15m</span>
            </div>
          </article>

          <article className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-base font-semibold text-on-surface">
                <ShieldCheck className="w-5 h-5 text-safe" aria-hidden="true" />
                <span>Trust &amp; Verification Engine</span>
              </span>
              <PillBadge tone="safe">Human-Verified Gate</PillBadge>
            </div>
            <p className="text-sm text-text-secondary">
              Evaluates report completeness, duplicate UTR hashes, and independent merchant
              corroboration before an incident is marked Verified.
            </p>
            <div className="bg-surface-secondary rounded-lg p-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-on-surface">
                Independent Supporting Reports: 3
              </span>
              <span className="font-mono text-on-safe-container">No Duplicates</span>
            </div>
          </article>

          <article className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-base font-semibold text-on-surface">
                <Megaphone className="w-5 h-5 text-info" aria-hidden="true" />
                <span>Predictive Alert Engine</span>
              </span>
              <PillBadge tone="info">Advisory Draft</PillBadge>
            </div>
            <p className="text-sm text-text-secondary">
              Surfaces emerging local scam waves and drafts community advisories with recommended
              radius for administrator approval.
            </p>
            <div className="bg-surface-secondary rounded-lg p-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-on-surface">
                Suggested Radius: 2 km · Evening Rush
              </span>
              <Link to="/admin/alerts" className="font-mono text-primary hover:underline">
                Review Draft →
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* Recent Incident Queue Table */}
      <section className="bg-surface-card border border-outline-variant rounded-xl shadow-sm overflow-x-auto">
        <div className="p-5 border-b border-outline-variant flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-on-surface">Recent Incident Queue</h2>
          <Link
            to="/admin/incidents"
            className="text-sm font-semibold text-primary hover:underline"
          >
            Open Full Queue
          </Link>
        </div>
        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-secondary border-b border-outline-variant">
            <tr>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                Incident ID
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                Incident Type
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                Approximate Zone
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                Advisory Confidence
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                Verification Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant text-sm">
            {data.incidents.map((inc) => (
              <tr key={inc.id} className="hover:bg-surface">
                <td className="px-4 py-3.5 font-mono text-xs font-semibold text-primary">
                  <Link to={`/admin/incidents/${inc.id}`} className="hover:underline">
                    {inc.referenceCode}
                  </Link>
                </td>
                <td className="px-4 py-3.5 text-on-surface">{inc.categoryLabel}</td>
                <td className="px-4 py-3.5 text-text-secondary">
                  {inc.zone}, {inc.city}
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-on-surface capitalize">
                  {inc.confidenceBand} ({inc.corroborationCount} reports)
                </td>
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
