import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { merchantRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { IncidentStatusBadge, PillBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';

export function IncidentHistoryPage() {
  const loader = useCallback(() => merchantRepository.getMerchantIncidents(), []);
  const { data, loading, error, reload } = useAsyncData(loader);
  const [statusFilter, setStatusFilter] = useState('all');

  if (loading) return <LoadingState label="Loading your shop incident history..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load incident history.'} onRetry={reload} />;
  }

  const filtered =
    statusFilter === 'all' ? data : data.filter((item) => item.status === statusFilter);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">Incident History</h1>
          <p className="text-sm text-text-secondary">
            Track verification progress and advisory AI triage results for reports submitted by your
            shop.
          </p>
        </div>

        <Link
          to="/merchant/report"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-high-risk text-on-high-risk text-sm font-semibold hover:bg-on-high-risk-container"
        >
          <ShieldAlert className="w-4 h-4" />
          New Fraud Report
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'verified', 'under_review', 'low_confidence'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              statusFilter === st
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-card text-text-secondary border-outline-variant hover:text-on-surface'
            }`}
          >
            {st === 'all' ? 'All Reports' : st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No reports in this category"
          description="You have not submitted any suspicious UPI incident reports matching this filter."
          action={
            <Link
              to="/merchant/report"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
            >
              Report an Incident
            </Link>
          }
        />
      ) : (
        <div className="bg-surface-card border border-outline-variant rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-secondary border-b border-outline-variant">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Reference ID
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Incident &amp; Technique
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Amount / UTR
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Evidence
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-sm">
              {filtered.map((inc) => (
                <tr key={inc.id} className="hover:bg-surface">
                  <td className="px-4 py-3.5 font-mono text-xs font-semibold text-on-surface">
                    {inc.referenceCode}
                    <div className="text-text-muted font-sans font-normal">{inc.timeAgo}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-on-surface">{inc.categoryLabel}</div>
                    <div className="text-xs text-text-secondary">{inc.scamTechnique}</div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-on-surface">
                    {inc.amountPaise ? `₹${(inc.amountPaise / 100).toLocaleString('en-IN')}` : '—'}
                    <div className="text-text-muted">{inc.utrMasked ?? 'No UTR'}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    {inc.evidenceStatus === 'quarantined_pii' ? (
                      <PillBadge tone="high-risk">Quarantined (OTP/PIN)</PillBadge>
                    ) : inc.evidenceStatus === 'clean' ? (
                      <PillBadge tone="safe">Attached &amp; Screened</PillBadge>
                    ) : (
                      <PillBadge tone="neutral">None</PillBadge>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <IncidentStatusBadge status={inc.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
