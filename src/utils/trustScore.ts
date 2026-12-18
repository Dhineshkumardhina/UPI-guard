import {
  Language,
  MerchantVerificationBadge,
  RegisteredMerchant,
} from '../types';

export interface ComputedMerchantTrust {
  score: number;
  accuracyPercent: number;
  avgResponseMinutes: number;
  verifiedReportsCount: number;
  falseFlaggedCount: number;
  corroborationsCount: number;
  verificationsTotal: number;
  rewardPoints: number;
  level: number;
  levelLabelEn: string;
  levelLabelTa: string;
  nextLevelPoints: number;
  levelProgressPercent: number;
  badge: MerchantVerificationBadge;
  trustStanding: 'Trusted' | 'Standard' | 'New';
}

export const BADGE_META: Record<
  MerchantVerificationBadge,
  {
    en: string;
    ta: string;
    descEn: string;
    descTa: string;
    bgClass: string;
    textClass: string;
    borderClass: string;
  }
> = {
  sentinel_gold: {
    en: 'Neighbourhood Sentinel',
    ta: 'பகுதி காவலர் (தங்கம்)',
    descEn: '85%+ accuracy, <= 8 min response & 3+ verified alerts',
    descTa: '85%+ துல்லியம், <= 8 நிமிட பதில் & 3+ உறுதி எச்சரிக்கைகள்',
    bgClass: 'bg-warning-container',
    textClass: 'text-on-warning-container',
    borderClass: 'border-warning/40',
  },
  verified_guardian: {
    en: 'Verified Guardian',
    ta: 'சரிபார்க்கப்பட்ட பாதுகாவலர்',
    descEn: 'High reporting accuracy with verified community corroborations',
    descTa: 'உறுதிப்படுத்தப்பட்ட சமூக ஒத்துழைப்புடன் அதிக துல்லியம்',
    bgClass: 'bg-safe-container',
    textClass: 'text-on-safe-container',
    borderClass: 'border-safe/30',
  },
  fast_responder: {
    en: 'Rapid Responder',
    ta: 'விரைவு பதிலளிப்பவர்',
    descEn: 'Responds & corroborates nearby threats within 10 minutes',
    descTa: '10 நிமிடத்திற்குள் அருகிலுள்ள அச்சுறுத்தல்களை உறுதிப்படுத்துபவர்',
    bgClass: 'bg-info-container',
    textClass: 'text-on-info-container',
    borderClass: 'border-info/30',
  },
  community_member: {
    en: 'Active Member',
    ta: 'செயலில் உள்ள உறுப்பினர்',
    descEn: 'Building verified accuracy and response history',
    descTa: 'சரிபார்ப்பு துல்லியம் மற்றும் பதில் வரலாற்றை உருவாக்குகிறது',
    bgClass: 'bg-surface-secondary',
    textClass: 'text-on-surface-secondary',
    borderClass: 'border-outline-variant',
  },
};

export function getBadgeLabel(
  badge: MerchantVerificationBadge,
  language: Language
): string {
  return BADGE_META[badge][language];
}

const LEVEL_TIERS = [
  { minPts: 0, nextPts: 250, level: 1, en: 'Watchful Merchant', ta: 'விழிப்புணர்வு வணிகர்' },
  { minPts: 250, nextPts: 500, level: 2, en: 'Street Ally', ta: 'தெரு பாதுகாப்பு கூட்டாளர்' },
  { minPts: 500, nextPts: 800, level: 3, en: 'Zone Verifier', ta: 'மண்டல சரிபார்ப்பாளர்' },
  { minPts: 800, nextPts: 1150, level: 4, en: 'Community Defender', ta: 'சமூகப் பாதுகாவலர்' },
  { minPts: 1150, nextPts: 1500, level: 5, en: 'District Sentinel', ta: 'மாவட்ட முதன்மைக் காவலர்' },
];

export function computeMerchantTrust(
  merchant: RegisteredMerchant
): ComputedMerchantTrust {
  const reports = Math.max(0, merchant.reportsSubmitted);
  const verified =
    merchant.verifiedReportsCount ??
    (merchant.trustStanding === 'Trusted'
      ? Math.max(1, Math.round(reports * 0.85))
      : merchant.trustStanding === 'Standard'
        ? Math.max(1, Math.floor(reports * 0.6))
        : 0);
  const flagged = merchant.falseFlaggedCount ?? 0;
  const corroborations =
    merchant.corroborationsCount ??
    (merchant.trustStanding === 'Trusted' ? 3 : merchant.trustStanding === 'Standard' ? 1 : 0);
  const avgResponseMinutes =
    merchant.avgResponseMinutes ??
    (merchant.trustStanding === 'Trusted'
      ? 5
      : merchant.trustStanding === 'Standard'
        ? 11
        : 22);

  const totalChecked = Math.max(1, reports + corroborations);
  const positiveWeight = verified + corroborations * 0.85;
  const rawAccuracy =
    reports + corroborations === 0
      ? 70
      : Math.round(
          Math.max(
            20,
            Math.min(99, (positiveWeight / totalChecked) * 100 - flagged * 18)
          )
        );

  // 1. Accuracy component (up to 60 pts)
  const accuracyPoints = (rawAccuracy / 100) * 60;

  // 2. Quick response speed component (up to 30 pts)
  let speedPoints = 10;
  if (avgResponseMinutes <= 4) speedPoints = 30;
  else if (avgResponseMinutes <= 7) speedPoints = 27;
  else if (avgResponseMinutes <= 10) speedPoints = 23;
  else if (avgResponseMinutes <= 15) speedPoints = 18;
  else if (avgResponseMinutes <= 25) speedPoints = 13;

  // 3. Community contribution component (up to 10 pts)
  const participationPoints = Math.min(10, verified * 2.5 + corroborations * 1.5);

  const rawScore = Math.round(
    Math.max(25, Math.min(99, accuracyPoints + speedPoints + participationPoints - flagged * 12))
  );

  const totalVerifiedContributions = verified + corroborations;

  // Gamified reward points:
  // +120 per verified report, +60 per community corroboration, speed bonus, trust multiplier
  const speedBonus = avgResponseMinutes <= 5 ? 80 : avgResponseMinutes <= 10 ? 45 : 15;
  const rewardPoints = Math.max(
    40,
    Math.round(
      verified * 120 +
        corroborations * 60 +
        speedBonus +
        rawScore * 3 -
        flagged * 100
    )
  );

  let tier = LEVEL_TIERS[0];
  for (const candidate of LEVEL_TIERS) {
    if (rewardPoints >= candidate.minPts) tier = candidate;
  }
  const span = Math.max(1, tier.nextPts - tier.minPts);
  const levelProgressPercent = Math.min(
    100,
    Math.max(8, Math.round(((rewardPoints - tier.minPts) / span) * 100))
  );

  let badge: MerchantVerificationBadge = 'community_member';
  if (
    rawScore >= 86 &&
    rawAccuracy >= 82 &&
    avgResponseMinutes <= 8 &&
    totalVerifiedContributions >= 4
  ) {
    badge = 'sentinel_gold';
  } else if (
    rawScore >= 72 &&
    rawAccuracy >= 72 &&
    totalVerifiedContributions >= 2
  ) {
    badge = 'verified_guardian';
  } else if (avgResponseMinutes <= 10 && rawScore >= 58) {
    badge = 'fast_responder';
  }

  const trustStanding: 'Trusted' | 'Standard' | 'New' =
    rawScore >= 74 ? 'Trusted' : rawScore >= 55 ? 'Standard' : 'New';

  return {
    score: rawScore,
    accuracyPercent: rawAccuracy,
    avgResponseMinutes,
    verifiedReportsCount: verified,
    falseFlaggedCount: flagged,
    corroborationsCount: corroborations,
    verificationsTotal: totalVerifiedContributions,
    rewardPoints,
    level: tier.level,
    levelLabelEn: tier.en,
    levelLabelTa: tier.ta,
    nextLevelPoints: tier.nextPts,
    levelProgressPercent,
    badge,
    trustStanding,
  };
}

export function withComputedTrust(
  merchant: RegisteredMerchant
): RegisteredMerchant {
  const metrics = computeMerchantTrust(merchant);
  return {
    ...merchant,
    verifiedReportsCount: metrics.verifiedReportsCount,
    falseFlaggedCount: metrics.falseFlaggedCount,
    corroborationsCount: metrics.corroborationsCount,
    avgResponseMinutes: metrics.avgResponseMinutes,
    trustScore: metrics.score,
    verificationBadge: metrics.badge,
    rewardPoints: metrics.rewardPoints,
    trustStanding: metrics.trustStanding,
  };
}
