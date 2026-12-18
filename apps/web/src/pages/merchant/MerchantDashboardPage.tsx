import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  ClipboardList,
  Clock,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { merchantRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { IncidentStatusBadge, PillBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { MapCanvas } from '@/components/ui/MapCanvas';

export function MerchantDashboardPage() {
  const { merchantSession } = useAuth();
  const loader = useCallback(() => merchantRepository.getDashboardData(), []);
  const { data, loading, error, reload } = useAsyncData(loader);

  if (loading) return <LoadingState label="Loading neighbourhood protection summary..." />;
  if (error || !data) {
    return <ErrorState message={error ?? 'Failed to load dashboard.'} onRetry={reload} />;
  }

  const myReportsCount = data.incidents.filter((i) => i.reportedByCurrentMerchant).length;
  const underReviewCount = data.incidents.filter((i) => i.status === 'under_review').length;

  return (
    <div className="flex flex-col gap-6">
      {/* Welcome + Emergency Report CTA (Stitch parity) */}
      <section className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">
            Good Morning, {merchantSession?.fullName.split(' ')[0] ?? 'Merchant'}!
          </h1>
          <p className="text-sm text-text-secondary">
            Your neighbourhood protection status is active for {merchantSession?.zone} Zone (
            {merchantSession?.alertRadiusKm ?? 2} km radius).
          </p>
        </div>

        <Link
          to="/merchant/report"
          className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-lg bg-high-risk text-on-high-risk text-xs sm:text-sm font-semibold shadow-sm hover:bg-on-high-risk-container transition-colors shrink-0"
        >
          <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          <span className="whitespace-nowrap">REPORT SUSPICIOUS ACTIVITY</span>
        </Link>
      </section>

      {/* 4 Summary KPI Cards */}
      <section
        aria-label="Neighbourhood Summary"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
      >
        <article className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-secondary">Nearby Active Alerts</h2>
            <BellRing className="w-5 h-5 text-high-risk" aria-hidden="true" />
          </header>
          <div>
            <p className="text-3xl font-bold text-on-surface tabular-nums">{data.alerts.length}</p>
            <p className="text-sm text-text-secondary">
              Within {merchantSession?.alertRadiusKm ?? 2} km radius
            </p>
          </div>
        </article>

        <article className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-secondary">Incidents Reported</h2>
            <ClipboardList className="w-5 h-5 text-primary" aria-hidden="true" />
          </header>
          <div>
            <p className="text-3xl font-bold text-on-surface tabular-nums">{myReportsCount}</p>
            <p className="text-sm text-text-secondary">Submitted by your shop</p>
          </div>
        </article>

        <article className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-secondary">Reports Under Review</h2>
            <Clock className="w-5 h-5 text-warning" aria-hidden="true" />
          </header>
          <div>
            <p className="text-3xl font-bold text-on-surface tabular-nums">{underReviewCount}</p>
            <p className="text-sm text-text-secondary">Awaiting verification check</p>
          </div>
        </article>

        <article className="bg-surface-card border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-secondary">Community Risk Level</h2>
            <Shield className="w-5 h-5 text-warning" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1.5">
            <PillBadge tone="warning">Elevated Risk</PillBadge>
            <p className="text-sm text-text-secondary">Verify bank SMS before handing goods</p>
          </div>
        </article>
      </section>

      {/* Nearby Fraud Alerts + Local Map Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-on-surface">Nearby Fraud Alerts</h2>
              <p className="text-sm text-text-secondary">
                Approximate locations only · Merchant privacy protected
              </p>
            </div>
            <Link
              to="/merchant/alerts"
              className="text-sm font-semibold text-primary hover:underline"
            >
              View All
            </Link>
          </div>

          {data.incidents.length === 0 ? (
            <EmptyState
              title="No nearby alerts right now"
              description="Your neighbourhood currently has no active fraud advisories."
            />
          ) : (
            <div className="flex flex-col gap-3">
              {data.incidents.slice(0, 3).map((inc) => (
                <article
                  key={inc.id}
                  className="border border-outline-variant rounded-xl p-4 flex flex-col gap-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-on-surface">
                        {inc.categoryLabel}
                      </h3>
                      <p className="text-xs text-text-secondary">
                        {inc.zone} · ~{inc.distanceMeters} m away · {inc.timeAgo}
                      </p>
                    </div>
                    <IncidentStatusBadge status={inc.status} />
                  </div>
                  <p className="text-sm text-text-secondary">{inc.description}</p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-5 flex flex-col gap-6">
          <div className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-on-surface">Local Fraud Activity Map</h2>
              <Link
                to="/merchant/map"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Open Full Map →
              </Link>
            </div>
            <MapCanvas
              clusters={data.clusters}
              compact
              radiusLabel={`${merchantSession?.alertRadiusKm ?? 2} km Radius`}
            />
          </div>

          <div className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-2">
            <h2 className="text-base font-semibold text-on-surface">Community Protection Update</h2>
            <p className="text-sm text-text-secondary">
              Always confirm credit in your own merchant bank app or soundbox before completing a
              sale—never rely solely on a customer&apos;s phone screen.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
