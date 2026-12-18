import { useState } from 'react';
import { CheckCircle2, Shield } from 'lucide-react';

export function SystemSettingsPage() {
  const [requireReviewerForSevere, setRequireReviewerForSevere] = useState(true);
  const [evidenceRetentionDays, setEvidenceRetentionDays] = useState('90');
  const [piiQuarantineHours, setPiiQuarantineHours] = useState('24');
  const [kAnonymityMin, setKAnonymityMin] = useState('5');
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="max-w-3xl flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">System Settings</h1>
        <p className="text-sm text-text-secondary">
          Configure platform governance gates, DPDP data retention windows, and privacy thresholds.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-5"
      >
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary" />
          <h2 className="text-base font-semibold text-on-surface">
            Governance &amp; Retention Policies
          </h2>
        </div>

        <label className="flex items-center justify-between gap-4 py-2 border-b border-outline-variant cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-on-surface">
              Mandatory Human Sign-Off for Severe Alerts
            </p>
            <p className="text-xs text-text-secondary">
              Predictive Alert Engine drafts remain in Pending Approval until reviewed.
            </p>
          </div>
          <input
            type="checkbox"
            checked={requireReviewerForSevere}
            onChange={(e) => setRequireReviewerForSevere(e.target.checked)}
            className="w-4 h-4 rounded text-primary focus:ring-primary"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              Clean Evidence Retention (Days)
            </span>
            <input
              type="number"
              min={30}
              max={365}
              value={evidenceRetentionDays}
              onChange={(e) => setEvidenceRetentionDays(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm font-mono"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              Quarantined PII Purge (Hours)
            </span>
            <input
              type="number"
              min={1}
              max={48}
              value={piiQuarantineHours}
              onChange={(e) => setPiiQuarantineHours(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm font-mono"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              Analytics k-Anonymity Floor
            </span>
            <input
              type="number"
              min={3}
              max={20}
              value={kAnonymityMin}
              onChange={(e) => setKAnonymityMin(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm font-mono"
            />
          </label>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
          {saved ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-safe">
              <CheckCircle2 className="w-4 h-4" /> Policy settings saved in dev session
            </span>
          ) : (
            <span className="text-xs text-text-secondary">
              Changes in production require Admin MFA and emit an audit_logs entry.
            </span>
          )}
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container"
          >
            Save System Policy
          </button>
        </div>
      </form>
    </div>
  );
}
