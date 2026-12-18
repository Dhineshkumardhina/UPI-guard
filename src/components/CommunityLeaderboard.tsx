import { useMemo, useState } from 'react';
import { Award, Medal, ShieldCheck, Star, Trophy, Zap } from 'lucide-react';
import { Language, MerchantProfile, RegisteredMerchant } from '../types';
import { getText } from '../i18n';
import {
  BADGE_META,
  ComputedMerchantTrust,
  computeMerchantTrust,
} from '../utils/trustScore';
import { MerchantTrustBadge } from './MerchantTrustBadge';

interface CommunityLeaderboardProps {
  registeredMerchants: RegisteredMerchant[];
  merchantProfile: MerchantProfile;
  activeShopTrust: ComputedMerchantTrust;
  language: Language;
}

type LeaderboardSort = 'points' | 'score' | 'speed';

export function CommunityLeaderboard({
  registeredMerchants,
  merchantProfile,
  activeShopTrust,
  language,
}: CommunityLeaderboardProps) {
  const t = getText(language);
  const [sortBy, setSortBy] = useState<LeaderboardSort>('points');

  const rankedEntries = useMemo(() => {
    const items = registeredMerchants.map((m) => ({
      merchant: m,
      metrics: computeMerchantTrust(m),
      isOwnShop: m.shopName === merchantProfile.shopName || m.id === 'M-1041',
    }));

    return items.sort((a, b) => {
      if (sortBy === 'score') return b.metrics.score - a.metrics.score;
      if (sortBy === 'speed')
        return a.metrics.avgResponseMinutes - b.metrics.avgResponseMinutes;
      return b.metrics.rewardPoints - a.metrics.rewardPoints;
    });
  }, [registeredMerchants, merchantProfile.shopName, sortBy]);

  // Rank by points for official rank & Top 3 podium
  const pointsRanked = useMemo(
    () =>
      [...registeredMerchants]
        .map((m) => ({
          merchant: m,
          metrics: computeMerchantTrust(m),
          isOwnShop: m.shopName === merchantProfile.shopName || m.id === 'M-1041',
        }))
        .sort((a, b) => b.metrics.rewardPoints - a.metrics.rewardPoints),
    [registeredMerchants, merchantProfile.shopName]
  );

  const ownRankIndex = pointsRanked.findIndex((e) => e.isOwnShop);
  const ownRank = ownRankIndex >= 0 ? ownRankIndex + 1 : 1;
  const topThree = pointsRanked.slice(0, 3);

  const podiumIcons = [Trophy, Award, Medal];
  const podiumIconColor = ['text-warning', 'text-text-secondary', 'text-on-warning-container'];

  return (
    <div className="flex flex-col gap-5">
      {/* Your Shop Trust, Reward Points & Protector Level Progress */}
      <section className="bg-surface-card border border-outline-variant rounded-md p-5 sm:p-6 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-title text-base sm:text-lg font-semibold text-on-surface">
              {t.trustBadges.cardTitle}
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              {t.trustBadges.formulaNote}
            </p>
          </div>
          <MerchantTrustBadge
            badge={activeShopTrust.badge}
            score={activeShopTrust.score}
            language={language}
          />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-surface-secondary rounded p-3">
            <p className="text-xs text-text-secondary">{t.leaderboard.colPoints}</p>
            <p className="font-headline text-2xl font-bold text-warning tabular-nums mt-0.5">
              {activeShopTrust.rewardPoints.toLocaleString()}{' '}
              <span className="text-xs font-semibold text-text-secondary">
                {t.leaderboard.pointsUnit}
              </span>
            </p>
          </div>
          <div className="bg-surface-secondary rounded p-3">
            <p className="text-xs text-text-secondary">{t.leaderboard.yourRankLabel}</p>
            <p className="font-headline text-2xl font-bold text-primary tabular-nums mt-0.5">
              #{ownRank}{' '}
              <span className="text-xs font-normal text-text-secondary">
                / {pointsRanked.length}
              </span>
            </p>
          </div>
          <div className="bg-surface-secondary rounded p-3">
            <p className="text-xs text-text-secondary">{t.trustBadges.accuracyLabel}</p>
            <p className="font-headline text-2xl font-bold text-safe tabular-nums mt-0.5">
              {activeShopTrust.accuracyPercent}%
            </p>
          </div>
          <div className="bg-surface-secondary rounded p-3">
            <p className="text-xs text-text-secondary">{t.trustBadges.responseLabel}</p>
            <p className="font-headline text-2xl font-bold text-on-surface tabular-nums mt-0.5">
              {activeShopTrust.avgResponseMinutes} {t.trustBadges.minsUnit}
            </p>
          </div>
          <div className="bg-surface-secondary rounded p-3 col-span-2 lg:col-span-1">
            <p className="text-xs text-text-secondary">{t.trustBadges.verifiedLabel}</p>
            <p className="font-headline text-2xl font-bold text-on-surface tabular-nums mt-0.5">
              {activeShopTrust.verificationsTotal}
            </p>
          </div>
        </div>

        {/* Protector Level Milestone Bar */}
        <div className="pt-3 border-t border-outline-variant flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
              <Star className="w-4 h-4 text-warning" aria-hidden="true" />
              <span>
                {t.leaderboard.levelLabel} {activeShopTrust.level}:{' '}
                {language === 'ta'
                  ? activeShopTrust.levelLabelTa
                  : activeShopTrust.levelLabelEn}
              </span>
            </span>
            <span className="font-mono text-text-secondary tabular-nums">
              {activeShopTrust.rewardPoints} / {activeShopTrust.nextLevelPoints}{' '}
              {t.leaderboard.pointsUnit} ({activeShopTrust.levelProgressPercent}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-surface-secondary overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${activeShopTrust.levelProgressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Top 3 Verifying Merchants Podium + Interactive Leaderboard */}
      <section className="bg-surface-card border border-outline-variant rounded-md p-5 sm:p-6 shadow-sm flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-title text-base sm:text-lg font-semibold text-on-surface">
              {t.leaderboard.title}
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              {t.leaderboard.subtitle}
            </p>
          </div>

          <div
            role="group"
            aria-label="Sort leaderboard"
            className="inline-flex items-center gap-1 p-1 bg-surface-secondary rounded-md border border-outline-variant shrink-0 self-start"
          >
            {(
              [
                { key: 'points', label: t.leaderboard.sortPoints },
                { key: 'score', label: t.leaderboard.sortTrust },
                { key: 'speed', label: t.leaderboard.sortSpeed },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSortBy(opt.key)}
                aria-pressed={sortBy === opt.key}
                className={`px-2.5 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sortBy === opt.key
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-text-secondary hover:text-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Top 3 Podium Cards */}
        <div>
          <p className="text-xs font-semibold text-text-secondary mb-2.5">
            {t.leaderboard.topPodiumTitle}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-stretch">
            {topThree.map(({ merchant: m, metrics, isOwnShop }, idx) => {
              const Icon = podiumIcons[idx] ?? Award;
              const iconColor = podiumIconColor[idx] ?? 'text-primary';
              return (
                <article
                  key={m.id}
                  className={`border rounded-md p-4 flex flex-col justify-between gap-3 h-full ${
                    isOwnShop
                      ? 'border-primary/50 bg-primary-container/15'
                      : 'border-outline-variant bg-surface'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className={`w-5 h-5 shrink-0 ${iconColor}`} aria-hidden="true" />
                      <span className="font-mono text-xs font-bold text-on-surface tabular-nums">
                        #{idx + 1}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-bold text-primary tabular-nums whitespace-nowrap">
                      {metrics.rewardPoints.toLocaleString()} {t.leaderboard.pointsUnit}
                    </span>
                  </div>

                  <div>
                    <p className="font-title text-sm font-semibold text-on-surface">
                      {m.shopName}
                      {isOwnShop && (
                        <span className="ml-1.5 text-[11px] font-semibold text-primary">
                          ({language === 'ta' ? 'உங்கள் கடை' : 'Your Shop'})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {m.zone} · {metrics.accuracyPercent}% {t.trustBadges.accuracyLabel} ·{' '}
                      <span className="tabular-nums">
                        {metrics.avgResponseMinutes} {t.trustBadges.minsUnit}
                      </span>
                    </p>
                  </div>

                  <div className="pt-2 border-t border-outline-variant flex items-center justify-between gap-2">
                    <MerchantTrustBadge
                      badge={metrics.badge}
                      score={metrics.score}
                      language={language}
                      compact
                    />
                    <span className="font-mono text-[11px] font-semibold text-text-secondary tabular-nums">
                      {metrics.verificationsTotal} {language === 'ta' ? 'சரிபார்ப்பு' : 'verified'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Full Leaderboard Table */}
        <div className="overflow-x-auto border border-outline-variant rounded-md">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-secondary border-b border-outline-variant">
              <tr>
                <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-secondary">
                  {t.leaderboard.colRank}
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-secondary">
                  {t.leaderboard.colMerchant}
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-secondary">
                  {t.leaderboard.colBadge}
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-secondary text-right">
                  {t.leaderboard.colActions}
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-secondary text-right">
                  {t.leaderboard.colScore}
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-secondary text-right">
                  {t.leaderboard.colPoints}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {rankedEntries.map(({ merchant: m, metrics, isOwnShop }, idx) => (
                <tr
                  key={m.id}
                  className={isOwnShop ? 'bg-primary-container/20' : 'hover:bg-surface'}
                >
                  <td className="px-4 py-3 font-mono text-xs font-bold text-on-surface tabular-nums whitespace-nowrap">
                    #{idx + 1}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-sm font-semibold text-on-surface">
                      {m.shopName}
                      {isOwnShop && (
                        <span className="ml-1.5 text-[11px] font-semibold text-primary">
                          ({language === 'ta' ? 'உங்கள் கடை' : 'Your Shop'})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {m.zone} · {metrics.accuracyPercent}% ·{' '}
                      <span className="tabular-nums">
                        ~{metrics.avgResponseMinutes} {t.trustBadges.minsUnit}
                      </span>
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <MerchantTrustBadge
                      badge={metrics.badge}
                      language={language}
                      compact
                    />
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-on-surface tabular-nums whitespace-nowrap">
                    {metrics.verificationsTotal}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-on-surface tabular-nums whitespace-nowrap">
                    {metrics.score}/100
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-bold text-primary tabular-nums whitespace-nowrap">
                    {metrics.rewardPoints.toLocaleString()} {t.leaderboard.pointsUnit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* How Reward Points Are Earned + Verification Tiers */}
        <div className="pt-3 border-t border-outline-variant flex flex-col gap-3">
          <div>
            <p className="text-xs font-semibold text-text-secondary mb-2">
              {t.leaderboard.howToEarnTitle}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs text-on-surface-secondary">
              <div className="bg-surface-secondary rounded p-2.5 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-safe shrink-0" aria-hidden="true" />
                <span>{t.leaderboard.ruleVerified}</span>
              </div>
              <div className="bg-surface-secondary rounded p-2.5 flex items-center gap-2">
                <Award className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <span>{t.leaderboard.ruleCorroborate}</span>
              </div>
              <div className="bg-surface-secondary rounded p-2.5 flex items-center gap-2">
                <Zap className="w-4 h-4 text-warning shrink-0" aria-hidden="true" />
                <span>{t.leaderboard.ruleSpeed}</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-outline-variant">
            <p className="text-xs font-semibold text-text-secondary mb-2">
              {t.trustBadges.tiersTitle}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(
                [
                  'sentinel_gold',
                  'verified_guardian',
                  'fast_responder',
                  'community_member',
                ] as const
              ).map((tier) => (
                <div
                  key={tier}
                  className="bg-surface border border-outline-variant rounded p-2.5 flex flex-col gap-1.5"
                >
                  <MerchantTrustBadge badge={tier} language={language} compact />
                  <p className="text-[11px] text-text-secondary leading-snug">
                    {language === 'ta'
                      ? BADGE_META[tier].descTa
                      : BADGE_META[tier].descEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
