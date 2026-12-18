import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { adminRepository } from '@/data/repository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { IncidentStatusBadge, PillBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import type { IncidentStatus } from '@/types/domain';

export function IncidentInvestigationPage() {
  const { incidentId } = useParams();
  const { adminSession } = useAuth();

  const loader = useCallback(
    () => adminRepository.getIncidentById(incidentId ?? ''),
    [incidentId],
  );
  const { data: incident, loading, error, reload, setData } = useAsyncData(loader);

  const [decisionStatus, setDecisionStatus] = useState<IncidentStatus>('verified');
  const [rationale, setRationale] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  if (loading) return <LoadingState label="Loading incident investigation dossier..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!incident) {
    return (
      <EmptyState
        title="Incident Not Found"
        description="The requested incident reference does not exist in the current fixture set."
        action={
          <Link
            to="/admin/incidents"
            className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
          >
            Return to Incident Queue
          </Link>
        }
      />
    );
  }

  const handleDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rationale.trim().length < 10) {
      setFormError('Please provide an audit rationale (minimum 10 characters).');
      return;
    }
    setFormError(null);
    const updated = await adminRepository.updateIncidentStatus(
      incident.id,
      decisionStatus,
      rationale.trim(),
      adminSession?.fullName ?? 'Admin Reviewer',
    );
    if (updated) {
      setData(updated);
      setRationale('');
      setSavedBanner(`Decision recorded (${decisionStatus}) and written to audit_logs.`);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Link
        to="/admin/incidents"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-text-secondary hover:text-on-surface w-fit"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Incident Queue
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold font-mono text-on-surface">
              {incident.referenceCode}
            </h1>
            <IncidentStatusBadge status={incident.status} />
          </div>
          <p className="text-sm text-text-secondary mt-1">
            {incident.categoryLabel} · {incident.zone}, {incident.city} · Reported{' '}
            {incident.timeAgo}
          </p>
        </div>

        <div className="px-4 py-2 rounded-xl bg-surface-card border border-outline-variant text-right">
          <p className="text-xs text-text-secondary">Advisory Confidence Score</p>
          <p className="text-xl font-bold font-mono text-primary">
            {incident.confidenceScore} / 100
          </p>
        </div>
      </div>

      {savedBanner ? (
        <div
          role="status"
          className="p-3.5 rounded-lg bg-safe-container text-on-safe-container text-sm font-semibold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{savedBanner}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Evidence + Engine A Analysis */}
        <div className="xl:col-span-7 flex flex-col gap-5">
          <section className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-3">
            <h2 className="text-base font-semibold text-on-surface">Merchant Report Narrative</h2>
            <p className="text-sm text-on-surface">{incident.description}</p>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-outline-variant text-xs">
              <div>
                <dt className="text-text-secondary">Technique</dt>
                <dd className="font-semibold text-on-surface mt-0.5">{incident.scamTechnique}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Amount</dt>
                <dd className="font-mono font-semibold text-on-surface mt-0.5">
                  {incident.amountPaise ? `₹${(incident.amountPaise / 100).toLocaleString('en-IN')}` : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Masked UTR</dt>
                <dd className="font-mono font-semibold text-on-surface mt-0.5">
                  {incident.utrMasked ?? 'None'}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Corroborations</dt>
                <dd className="font-mono font-semibold text-on-surface mt-0.5">
                  {incident.corroborationCount} shops
                </dd>
              </div>
            </dl>
          </section>

          {/* Evidence Vault Panel */}
          <section className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-on-surface">Evidence Access Vault</h2>
              {incident.evidenceStatus === 'quarantined_pii' ? (
                <PillBadge tone="high-risk">Quarantined PII (24h Purge)</PillBadge>
              ) : incident.evidenceStatus === 'clean' ? (
                <PillBadge tone="safe">Screened · Signed URL Ready</PillBadge>
              ) : (
                <PillBadge tone="neutral">No Attachment</PillBadge>
              )}
            </div>

            {incident.evidenceStatus === 'quarantined_pii' ? (
              <div className="p-4 rounded-lg bg-high-risk-container text-on-high-risk-container text-sm flex items-start gap-2.5">
                <Lock className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Preview Blocked by Credential-Safety Policy</p>
                  <p className="text-xs mt-1">
                    {incident.analysis?.sensitiveDataWarning ??
                      'Sensitive credential detected. Evidence is quarantined for 24-hour purge.'}
                  </p>
                </div>
              </div>
            ) : incident.evidenceStatus === 'clean' ? (
              <div className="p-4 rounded-lg bg-surface-secondary border border-outline-variant flex items-center justify-between text-xs">
                <span className="font-mono text-on-surface">{incident.evidenceFileName}</span>
                <span className="text-text-secondary">
                  2-min Supabase Signed GET URL (audited on access)
                </span>
              </div>
            ) : (
              <p className="text-sm text-text-secondary">
                No screenshot was attached to this report.
              </p>
            )}
          </section>

          {/* Engine A Advisory Analysis */}
          {incident.analysis ? (
            <section className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-base font-semibold text-on-surface">
                  <Brain className="w-5 h-5 text-primary" />
                  <span>Engine A — Behaviour Intelligence Advisory</span>
                </span>
                <span className="font-mono text-xs text-text-secondary">
                  {incident.analysis.modelName}
                </span>
              </div>
              <p className="text-sm text-text-secondary">{incident.analysis.summary}</p>
              <ul className="list-disc pl-5 text-sm text-on-surface flex flex-col gap-1">
                {incident.analysis.tamperingCues.map((cue) => (
                  <li key={cue}>{cue}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        {/* Right: Human Verification Decision Form */}
        <aside className="xl:col-span-5 bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-primary" />
            <h2 className="text-base font-semibold text-on-surface">
              Human Verification Decision
            </h2>
          </div>

          <p className="text-xs text-text-secondary">
            All verification status changes are immutable and logged to <code>audit_logs</code>.
          </p>

          {formError ? (
            <div
              role="alert"
              className="p-3 rounded-lg bg-warning-container text-on-warning-container text-xs font-medium flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          <form onSubmit={handleDecision} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">New Verification Status</span>
              <select
                value={decisionStatus}
                onChange={(e) => setDecisionStatus(e.target.value as IncidentStatus)}
                className="min-h-[44px] rounded-lg border border-outline bg-surface-card text-sm px-3"
              >
                <option value="verified">Verified Incident</option>
                <option value="elevated_risk">Elevated Risk</option>
                <option value="under_review">Keep Under Review</option>
                <option value="low_confidence">Low Confidence</option>
                <option value="unsubstantiated">Unsubstantiated</option>
                <option value="flagged">Flag Abuse / False Report</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                Reviewer Audit Rationale *
              </span>
              <textarea
                rows={4}
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Document corroboration evidence and decision reasoning..."
                className="px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container"
            >
              Record Verification Decision
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
