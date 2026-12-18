import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { adminRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { IncidentStatusBadge, PillBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';

export function IncidentManagementPage() {
  const loader = useCallback(() => adminRepository.getAllIncidents(), []);
  const { data, loading, error, reload } = useAsyncData(loader);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  if (loading) return <LoadingState label="Loading incident moderation queue..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load incidents.'} onRetry={reload} />;
  }

  const filtered = data.filter((inc) => {
    const matchesStatus = statusFilter === 'all' || inc.status === statusFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      inc.referenceCode.toLowerCase().includes(q) ||
      inc.zone.toLowerCase().includes(q) ||
      inc.categoryLabel.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">Incident Management</h1>
        <p className="text-sm text-text-secondary">
          Triage reported incidents, inspect AI advisory cues, and open cases for verification
          review.
        </p>
      </div>

      <div className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by reference ID, zone, or category..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg border border-outline-variant bg-surface text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter incidents by status"
          className="min-h-[40px] rounded-lg border border-outline bg-surface-card text-sm px-3"
        >
          <option value="all">All Statuses</option>
          <option value="under_review">Under Review</option>
          <option value="verified">Verified</option>
          <option value="elevated_risk">Elevated Risk</option>
          <option value="low_confidence">Low Confidence</option>
          <option value="flagged">Flagged</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No incidents match your filters"
          description="Clear the search term or status filter to see all queued incidents."
        />
      ) : (
        <div className="bg-surface-card border border-outline-variant rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-secondary border-b border-outline-variant">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">Ref ID</th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Category &amp; Technique
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">Zone</th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Confidence
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Evidence
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Status
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-sm">
              {filtered.map((inc) => (
                <tr key={inc.id} className="hover:bg-surface">
                  <td className="px-4 py-3.5 font-mono text-xs font-semibold text-on-surface">
                    {inc.referenceCode}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-on-surface">{inc.categoryLabel}</div>
                    <div className="text-xs text-text-secondary">{inc.scamTechnique}</div>
                  </td>
                  <td className="px-4 py-3.5 text-text-secondary">{inc.zone}</td>
                  <td className="px-4 py-3.5 font-mono text-xs">
                    {inc.confidenceScore}/100 ({inc.confidenceBand})
                  </td>
                  <td className="px-4 py-3.5">
                    {inc.evidenceStatus === 'quarantined_pii' ? (
                      <PillBadge tone="high-risk">Quarantined PII</PillBadge>
                    ) : inc.evidenceStatus === 'clean' ? (
                      <PillBadge tone="safe">Screened</PillBadge>
                    ) : (
                      <PillBadge tone="neutral">None</PillBadge>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <IncidentStatusBadge status={inc.status} />
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Link
                      to={`/admin/incidents/${inc.id}`}
                      className="inline-flex items-center px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-on-primary-container"
                    >
                      Investigate
                    </Link>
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
