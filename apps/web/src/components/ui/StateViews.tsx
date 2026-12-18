import { AlertCircle, Database, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { DEV_FIXTURE_NOTICE } from '@/data/fixtures';

export function DevFixtureNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div
      role="status"
      className={`flex items-center justify-between gap-3 rounded-md border border-outline-variant bg-info-container/60 text-on-info-container ${
        compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Database className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="font-semibold shrink-0">{DEV_FIXTURE_NOTICE.badge}:</span>
        <span className="truncate">{DEV_FIXTURE_NOTICE.description}</span>
      </div>
    </div>
  );
}

export function LoadingState({ label = 'Loading intelligence data...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-surface-card border border-outline-variant rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-center"
    >
      <Loader2 className="w-7 h-7 text-primary animate-spin" aria-hidden="true" />
      <p className="text-sm font-medium text-text-secondary">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-surface-card border border-outline-variant rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-center">
      <div className="w-11 h-11 rounded-full bg-surface-secondary text-text-secondary flex items-center justify-center">
        <Inbox className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-on-surface">{title}</h3>
      <p className="text-sm text-text-secondary max-w-md">{description}</p>
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-high-risk-container border border-high-risk/30 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-on-high-risk-container shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold text-on-high-risk-container">Unable to Load Data</h3>
          <p className="text-sm text-on-high-risk-container/90">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-card border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-secondary shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
