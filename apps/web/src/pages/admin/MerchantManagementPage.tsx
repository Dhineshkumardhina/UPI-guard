import { useCallback, useState } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { adminRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { AccountStatusBadge, TrustStandingBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';

export function MerchantManagementPage() {
  const { adminSession } = useAuth();
  const loader = useCallback(() => adminRepository.getMerchants(), []);
  const { data, loading, error, reload, setData } = useAsyncData(loader);
  const [filter, setFilter] = useState('all');

  if (loading) return <LoadingState label="Loading registered merchants..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load merchants.'} onRetry={reload} />;
  }

  const handleToggle = async (merchantId: string) => {
    const updated = await adminRepository.toggleMerchantStatus(
      merchantId,
      adminSession?.fullName ?? 'Admin',
    );
    setData(updated);
  };

  const filtered = filter === 'all' ? data : data.filter((m) => m.status === filter);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">Merchant Management</h1>
          <p className="text-sm text-text-secondary">
            Monitor merchant trust standings, report accuracy, and account suspension controls.
          </p>
        </div>

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter merchants by status"
          className="min-h-[40px] rounded-lg border border-outline bg-surface-card text-sm px-3"
        >
          <option value="all">All Accounts</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No merchants match this filter"
          description="Switch to All Accounts to inspect registered merchants."
        />
      ) : (
        <div className="bg-surface-card border border-outline-variant rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-surface-secondary border-b border-outline-variant">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Shop &amp; Owner
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">Zone</th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Reports (Verified / Flagged)
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Trust Standing
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Account
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary text-right">
                  Governance
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.map((m) => (
                <tr key={m.id} className="hover:bg-surface">
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-on-surface">{m.businessName}</div>
                    <div className="text-xs text-text-secondary">
                      {m.ownerName} · {m.phoneMasked}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-text-secondary">
                    {m.zone}, {m.city}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs">
                    {m.reportsSubmitted} ({m.verifiedReports} verified / {m.flaggedReports} flagged)
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2">
                      <TrustStandingBadge standing={m.trustStanding} />
                      <span className="font-mono text-xs text-text-secondary">{m.trustScore}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <AccountStatusBadge status={m.status} />
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggle(m.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        m.status === 'active'
                          ? 'border-high-risk/40 text-high-risk hover:bg-high-risk-container'
                          : 'border-safe/40 text-safe hover:bg-safe-container'
                      }`}
                    >
                      {m.status === 'active' ? 'Suspend' : 'Reactivate'}
                    </button>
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
