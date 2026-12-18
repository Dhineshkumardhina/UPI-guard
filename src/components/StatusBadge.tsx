import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Flag,
  HelpCircle,
  Hourglass,
  Info,
} from 'lucide-react';
import { STATUS_LABELS } from '../i18n';
import { Language, VerificationStatus } from '../types';

interface StatusBadgeProps {
  status: VerificationStatus;
  language: Language;
  compact?: boolean;
}

export function StatusBadge({ status, language, compact = false }: StatusBadgeProps) {
  const label = STATUS_LABELS[status][language];

  if (status === 'verified') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded bg-high-risk-container text-on-high-risk-container font-semibold whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'elevated_risk') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded bg-high-risk text-on-high-risk font-semibold whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'under_review') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded bg-warning-container text-on-warning-container font-semibold whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <Hourglass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'unsubstantiated') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded bg-surface-secondary text-on-surface-secondary border border-outline font-semibold whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'flagged') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded bg-surface-secondary text-text-secondary border border-outline font-semibold whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded bg-info-container text-on-info-container font-semibold whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function TrustCheckBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded bg-safe-container text-on-safe-container px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
