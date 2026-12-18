import { useCallback, useState } from 'react';
import { adminRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { PillBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';

export function AuditLogsPage() {
  const loader = useCallback(() => adminRepository.getAuditLogs(), []);
  const { data, loading, error, reload } = useAsyncData(loader);
  const [actionFilter, setActionFilter] = useState('all');

  if (loading) return <LoadingState label="Loading immutable audit logs..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load audit logs.'} onRetry={reload} />;
  }

  const filtered =
    actionFilter === 'all' ? data : data.filter((row) => row.action.startsWith(actionFilter));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">Audit Logs</h1>
          <p className="text-sm text-text-secondary">
            Append-only security &amp; moderation trail (updates and deletes revoked at DB layer).
          </p>
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          aria-label="Filter audit logs by action domain"
          className="min-h-[40px] rounded-lg border border-outline bg-surface-card text-sm px-3"
        >
          <option value="all">All Actions</option>
          <option value="incident.">Incident Moderation</option>
          <option value="evidence.">Evidence Access / Quarantine</option>
          <option value="alert.">Alert Broadcasts</option>
          <option value="merchant.">Merchant Governance</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No audit events match this filter"
          description="Select All Actions to inspect the full compliance log."
        />
      ) : (
        <div className="bg-surface-card border border-outline-variant rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-surface-secondary border-b border-outline-variant">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Timestamp (UTC)
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">Actor</th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Action
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Resource
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Details
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-surface">
                  <td className="px-4 py-3 font-mono text-xs text-text-secondary whitespace-nowrap">
                    {log.timestamp.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-on-surface">{log.actorName}</div>
                    <div className="text-xs text-text-muted capitalize">{log.actorRole}</div>
                  </td>
                  <td className="px-4 py-3">
                    <PillBadge tone="primary">{log.action}</PillBadge>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-on-surface">
                    {log.resourceId}
                    <div className="text-text-muted">{log.requestId}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-text-secondary max-w-md">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
