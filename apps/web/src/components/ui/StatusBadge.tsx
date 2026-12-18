import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  AccountStatus,
  AlertSeverity,
  AlertStatus,
  IncidentStatus,
  TrustStanding,
} from '@/types/domain';

type BadgeTone = 'high-risk' | 'warning' | 'safe' | 'info' | 'primary' | 'neutral';

const TONE_CLASSES: Record<BadgeTone, string> = {
  'high-risk': 'bg-high-risk-container text-on-high-risk-container',
  warning: 'bg-warning-container text-on-warning-container',
  safe: 'bg-safe-container text-on-safe-container',
  info: 'bg-info-container text-on-info-container',
  primary: 'bg-primary-container text-on-primary-container',
  neutral: 'bg-surface-secondary text-on-surface-secondary',
};

export function PillBadge({
  tone,
  children,
  icon,
}: {
  tone: BadgeTone;
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold leading-none whitespace-nowrap ${TONE_CLASSES[tone]}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}

export function IncidentStatusBadge({ status }: { status: IncidentStatus }) {
  switch (status) {
    case 'verified':
      return (
        <PillBadge tone="high-risk" icon={<ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />}>
          Verified Incident
        </PillBadge>
      );
    case 'elevated_risk':
      return (
        <PillBadge tone="warning" icon={<AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}>
          Elevated Risk
        </PillBadge>
      );
    case 'under_review':
    case 'analyzing':
    case 'submitted':
      return (
        <PillBadge tone="warning" icon={<Clock className="w-3.5 h-3.5" aria-hidden="true" />}>
          Under Review
        </PillBadge>
      );
    case 'low_confidence':
      return (
        <PillBadge tone="info" icon={<Info className="w-3.5 h-3.5" aria-hidden="true" />}>
          Low Confidence
        </PillBadge>
      );
    case 'flagged':
      return (
        <PillBadge tone="high-risk" icon={<AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}>
          Flagged Report
        </PillBadge>
      );
    default:
      return <PillBadge tone="neutral">Unsubstantiated</PillBadge>;
  }
}

export function AlertSeverityBadge({ severity }: { severity: AlertSeverity }) {
  if (severity === 'severe') {
    return (
      <PillBadge tone="high-risk" icon={<ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />}>
        Severe Alert
      </PillBadge>
    );
  }
  if (severity === 'elevated') {
    return (
      <PillBadge tone="warning" icon={<AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}>
        Elevated Advisory
      </PillBadge>
    );
  }
  return (
    <PillBadge tone="info" icon={<Info className="w-3.5 h-3.5" aria-hidden="true" />}>
      Advisory
    </PillBadge>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  if (status === 'published') return <PillBadge tone="safe">Published</PillBadge>;
  if (status === 'draft') return <PillBadge tone="warning">Pending Approval</PillBadge>;
  if (status === 'retracted') return <PillBadge tone="high-risk">Retracted</PillBadge>;
  return <PillBadge tone="neutral">Expired</PillBadge>;
}

export function TrustStandingBadge({ standing }: { standing: TrustStanding }) {
  if (standing === 'trusted') {
    return (
      <PillBadge tone="safe" icon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}>
        Trusted
      </PillBadge>
    );
  }
  if (standing === 'restricted') return <PillBadge tone="high-risk">Restricted</PillBadge>;
  if (standing === 'standard') return <PillBadge tone="primary">Standard</PillBadge>;
  return <PillBadge tone="neutral">New</PillBadge>;
}

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  if (status === 'active') {
    return (
      <PillBadge tone="safe" icon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}>
        Active
      </PillBadge>
    );
  }
  if (status === 'suspended') return <PillBadge tone="high-risk">Suspended</PillBadge>;
  return <PillBadge tone="warning">Pending Verification</PillBadge>;
}
