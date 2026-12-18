import { useCallback, useState } from 'react';
import { merchantRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { MapCanvas } from '@/components/ui/MapCanvas';
import { PillBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import type { ZoneCluster } from '@/types/domain';

export function FraudMapPage() {
  const loader = useCallback(() => merchantRepository.getMapData(), []);
  const { data, loading, error, reload } = useAsyncData(loader);

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [radiusKm, setRadiusKm] = useState('2');
  const [dateRange, setDateRange] = useState('24h');
  const [category, setCategory] = useState('all');
  const [selectedCluster, setSelectedCluster] = useState<ZoneCluster | null>(null);

  if (loading) return <LoadingState label="Loading hyperlocal geospatial clusters..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Unable to load fraud map.'} onRetry={reload} />;
  }

  const filteredClusters = data.clusters.filter((c) => {
    if (category !== 'all' && !c.primaryCategory.toLowerCase().includes(category)) {
      return false;
    }
    return true;
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Header + Map/List Toggle (Stitch parity) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">
            Fraud Intelligence Map
          </h1>
          <p className="text-sm text-text-secondary">
            Approximate neighbourhood incident clusters. Exact merchant and customer addresses are
            never exposed.
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-outline-variant bg-surface-card p-1">
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
              viewMode === 'map'
                ? 'bg-primary text-on-primary'
                : 'text-text-secondary hover:text-on-surface'
            }`}
          >
            Map View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
              viewMode === 'list'
                ? 'bg-primary text-on-primary'
                : 'text-text-secondary hover:text-on-surface'
            }`}
          >
            List View
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <section
        aria-label="Map filters"
        className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm flex flex-wrap items-center gap-4"
      >
        <label className="flex items-center gap-2">
          <span className="text-xs font-semibold text-text-secondary">Radius:</span>
          <select
            value={radiusKm}
            onChange={(e) => setRadiusKm(e.target.value)}
            className="min-h-[40px] rounded-lg border border-outline bg-surface-card text-sm text-on-surface px-3 py-1.5"
          >
            <option value="1">1 km</option>
            <option value="2">2 km</option>
            <option value="5">5 km</option>
          </select>
        </label>

        <label className="flex items-center gap-2">
          <span className="text-xs font-semibold text-text-secondary">Date:</span>
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="min-h-[40px] rounded-lg border border-outline bg-surface-card text-sm text-on-surface px-3 py-1.5"
          >
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
        </label>

        <label className="flex items-center gap-2">
          <span className="text-xs font-semibold text-text-secondary">Category:</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-[40px] rounded-lg border border-outline bg-surface-card text-sm text-on-surface px-3 py-1.5"
          >
            <option value="all">All Incident Types</option>
            <option value="screenshot">Fake UPI Screenshot</option>
            <option value="payment">Payment Not Received</option>
            <option value="behaviour">Suspicious Behaviour</option>
          </select>
        </label>
      </section>

      {filteredClusters.length === 0 ? (
        <EmptyState
          title="No zone clusters match these filters"
          description="Expand your radius or choose All Incident Types to inspect neighbourhood intelligence."
        />
      ) : viewMode === 'map' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <section className="xl:col-span-8 bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm">
            <MapCanvas
              clusters={filteredClusters}
              selectedClusterId={selectedCluster?.id ?? null}
              onSelectCluster={setSelectedCluster}
              radiusLabel={`${radiusKm} km Radius`}
            />
          </section>

          <aside className="xl:col-span-4 bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
            <h2 className="text-lg font-semibold text-on-surface">Detected Zone Clusters</h2>
            <div className="flex flex-col gap-3">
              {filteredClusters.map((cluster) => {
                const isSelected = selectedCluster?.id === cluster.id;
                const badgeTone =
                  cluster.status === 'verified'
                    ? 'high-risk'
                    : cluster.status === 'under_review'
                      ? 'warning'
                      : 'info';
                const badgeLabel =
                  cluster.status === 'verified'
                    ? 'Verified'
                    : cluster.status === 'under_review'
                      ? 'Under Review'
                      : 'Low Confidence';
                return (
                  <button
                    key={cluster.id}
                    type="button"
                    onClick={() => setSelectedCluster(cluster)}
                    className={`text-left border rounded-xl p-4 flex flex-col gap-1.5 transition-colors ${
                      isSelected
                        ? 'border-primary bg-primary-container/30'
                        : 'border-outline-variant hover:border-primary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-sm font-semibold text-on-surface">
                        {cluster.zoneName}
                      </span>
                      <PillBadge tone={badgeTone}>{badgeLabel}</PillBadge>
                    </div>
                    <p className="text-xs text-text-secondary">
                      {cluster.incidentCount} independent reports · {cluster.primaryCategory} ·{' '}
                      {cluster.distanceLabel}
                    </p>
                    <p className="text-xs font-mono text-text-muted">
                      Window: {cluster.windowLabel} · {cluster.zoneCode}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      ) : (
        <section className="bg-surface-card border border-outline-variant rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-secondary border-b border-outline-variant">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">Zone</th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Primary Category
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Reports
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Distance
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-on-surface-secondary">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-sm">
              {filteredClusters.map((c) => (
                <tr key={c.id} className="hover:bg-surface">
                  <td className="px-4 py-3.5 font-semibold text-on-surface">{c.zoneName}</td>
                  <td className="px-4 py-3.5 text-text-secondary">{c.primaryCategory}</td>
                  <td className="px-4 py-3.5 font-mono tabular-nums">{c.incidentCount}</td>
                  <td className="px-4 py-3.5 text-text-secondary">{c.distanceLabel}</td>
                  <td className="px-4 py-3.5">
                    <PillBadge
                      tone={
                        c.status === 'verified'
                          ? 'high-risk'
                          : c.status === 'under_review'
                            ? 'warning'
                            : 'info'
                      }
                    >
                      {c.status.replace('_', ' ')}
                    </PillBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
