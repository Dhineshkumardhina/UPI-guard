import { Award, ShieldCheck, UserCheck, Zap } from 'lucide-react';
import { Language, MerchantVerificationBadge } from '../types';
import { BADGE_META } from '../utils/trustScore';

export function MerchantTrustBadge({
  badge,
  score,
  language,
  compact = false,
}: {
  badge: MerchantVerificationBadge;
  score?: number;
  language: Language;
  compact?: boolean;
}) {
  const meta = BADGE_META[badge];
  const Icon =
    badge === 'sentinel_gold'
      ? Award
      : badge === 'verified_guardian'
        ? ShieldCheck
        : badge === 'fast_responder'
          ? Zap
          : UserCheck;

  return (
    <span
      title={language === 'ta' ? meta.descTa : meta.descEn}
      className={`inline-flex items-center gap-1.5 rounded border font-semibold whitespace-nowrap ${meta.bgClass} ${meta.textClass} ${meta.borderClass} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
      <span>{meta[language]}</span>
      {typeof score === 'number' && (
        <span className="font-mono opacity-85 tabular-nums">· {score}/100</span>
      )}
    </span>
  );
}
