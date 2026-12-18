import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Code2,
  Copy,
  FileDown,
  Globe,
  Image as ImageIcon,
  Printer,
  ShieldCheck,
  Store,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getText } from '../i18n';
import { BADGE_META } from '../utils/trustScore';
import {
  buildTrustBadgeSvg,
  buildWebsiteEmbedHtml,
  CertificateBadgeStyle,
  downloadTrustBadgePng,
  downloadTrustBadgeSvg,
  exportTrustCertificatePdf,
  getCertificateIssuedDate,
  getMerchantCertificateId,
} from '../utils/trustCertificate';

function VerificationSealIcon({
  badge,
  className = 'w-4 h-4',
}: {
  badge: string;
  className?: string;
}) {
  if (badge === 'sentinel_gold') return <Award className={className} />;
  if (badge === 'verified_guardian') return <ShieldCheck className={className} />;
  if (badge === 'fast_responder') return <Zap className={className} />;
  return <UserCheck className={className} />;
}

export function MerchantTrustCertificateWidget({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { language, merchantProfile, activeShopTrust, pushToast } = useApp();
  const t = getText(language);

  const [displayMode, setDisplayMode] = useState<'website' | 'counter'>('website');
  const [badgeStyle, setBadgeStyle] = useState<CertificateBadgeStyle>('light');
  const [copiedType, setCopiedType] = useState<'html' | 'svg' | null>(null);
  const [isExportingPng, setIsExportingPng] = useState(false);

  const certId = useMemo(
    () => getMerchantCertificateId(merchantProfile),
    [merchantProfile]
  );
  const issuedDate = useMemo(() => getCertificateIssuedDate(), []);
  const badgeMeta = BADGE_META[activeShopTrust.badge];

  const embedHtml = useMemo(
    () =>
      buildWebsiteEmbedHtml({
        profile: merchantProfile,
        trust: activeShopTrust,
        language,
        style: badgeStyle,
        issuedDate,
      }),
    [merchantProfile, activeShopTrust, language, badgeStyle, issuedDate]
  );

  const inlineSvg = useMemo(
    () =>
      buildTrustBadgeSvg({
        profile: merchantProfile,
        trust: activeShopTrust,
        language,
        style: badgeStyle,
        issuedDate,
      }),
    [merchantProfile, activeShopTrust, language, badgeStyle, issuedDate]
  );

  // Deterministic 7x7 verification seal matrix matching PDF export
  const matrixCells = useMemo(() => {
    const seedSum = certId
      .split('')
      .reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 3), 0);
    const cells: { row: number; col: number }[] = [];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 7; col++) {
        const isCorner =
          (row < 2 && col < 2) || (row < 2 && col > 4) || (row > 4 && col < 2);
        const hashBit = (seedSum + row * 11 + col * 17) % 3 !== 0;
        if (isCorner || hashBit) cells.push({ row, col });
      }
    }
    return cells;
  }, [certId]);

  const handleCopy = async (kind: 'html' | 'svg') => {
    const text = kind === 'html' ? embedHtml : inlineSvg;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      pushToast({
        title: t.trustCertificate.copiedLabel,
        description:
          kind === 'html'
            ? t.trustCertificate.copyHtmlBtn
            : t.trustCertificate.copySvgBtn,
        variant: 'success',
      });
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      pushToast({
        title: language === 'ta' ? 'நகலெடுக்க முடியவில்லை' : 'Clipboard access blocked',
        description:
          language === 'ta'
            ? 'கீழே உள்ள குறியீட்டைத் தேர்ந்தெடுத்து நகலெடுக்கவும்.'
            : 'Please select and copy the embed snippet manually below.',
        variant: 'warning',
      });
    }
  };

  const handleDownloadSvg = () => {
    const fileName = downloadTrustBadgeSvg({
      profile: merchantProfile,
      trust: activeShopTrust,
      language,
      style: badgeStyle,
    });
    pushToast({
      title: language === 'ta' ? 'SVG பதிவிறக்கப்பட்டது' : 'SVG badge downloaded',
      description: fileName,
      variant: 'success',
    });
  };

  const handleDownloadPng = async () => {
    setIsExportingPng(true);
    try {
      const fileName = await downloadTrustBadgePng({
        profile: merchantProfile,
        trust: activeShopTrust,
        language,
        style: badgeStyle === 'compact' && displayMode === 'counter' ? 'light' : badgeStyle,
      });
      pushToast({
        title: language === 'ta' ? 'PNG பதிவிறக்கப்பட்டது' : 'Counter PNG downloaded',
        description: fileName,
        variant: 'success',
      });
    } catch {
      pushToast({
        title: language === 'ta' ? 'PNG உருவாக்க முடியவில்லை' : 'Could not generate PNG',
        description:
          language === 'ta'
            ? 'பதில் SVG அல்லது PDF பதிவிறக்கத்தைப் பயன்படுத்தவும்.'
            : 'Try downloading the SVG or Counter PDF instead.',
        variant: 'error',
      });
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDownloadPdf = () => {
    const { fileName } = exportTrustCertificatePdf({
      profile: merchantProfile,
      trust: activeShopTrust,
    });
    pushToast({
      title:
        language === 'ta'
          ? 'கவுண்டர் சான்றிதழ் PDF பதிவிறக்கப்பட்டது'
          : 'Counter certificate PDF downloaded',
      description: fileName,
      variant: 'success',
    });
  };

  const isNavyPreview = badgeStyle === 'navy';

  return (
    <section
      aria-label={t.trustCertificate.sectionTitle}
      className={`bg-surface-card border border-outline-variant rounded-md shadow-sm flex flex-col gap-5 ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      }`}
    >
      {/* Header & Mode Switch */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-title text-lg font-semibold text-on-surface">
            {t.trustCertificate.sectionTitle}
          </h2>
          <p className="text-sm text-text-secondary max-w-2xl">
            {t.trustCertificate.sectionSub}
          </p>
          <p className="text-xs text-text-muted pt-0.5 flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold text-primary tabular-nums">
              {t.trustCertificate.certIdLabel}: {certId}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.trustCertificate.issuedLabel} ({issuedDate})
            </span>
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex rounded-md border border-outline-variant bg-surface-secondary p-1 self-start shrink-0">
          <button
            type="button"
            onClick={() => setDisplayMode('website')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              displayMode === 'website'
                ? 'bg-surface-card text-on-surface shadow-sm'
                : 'text-text-secondary hover:text-on-surface'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>{t.trustCertificate.modeWebsite}</span>
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('counter')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              displayMode === 'counter'
                ? 'bg-surface-card text-on-surface shadow-sm'
                : 'text-text-secondary hover:text-on-surface'
            }`}
          >
            <Store className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>{t.trustCertificate.modeCounter}</span>
          </button>
        </div>
      </div>

      {/* Visual Style Selector (Website Embed Mode) */}
      {displayMode === 'website' && (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
          <span className="text-xs font-semibold text-text-secondary">
            {t.trustCertificate.styleLabel}
          </span>
          <div className="inline-flex rounded-md border border-outline-variant bg-surface-secondary p-1">
            {(
              [
                { id: 'light', label: t.trustCertificate.styleLight },
                { id: 'navy', label: t.trustCertificate.styleNavy },
                { id: 'compact', label: t.trustCertificate.styleCompact },
              ] as { id: CertificateBadgeStyle; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBadgeStyle(opt.id)}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  badgeStyle === opt.id
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-text-secondary hover:text-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Live Preview Canvas */}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-text-secondary">
          {t.trustCertificate.previewHeading}
        </span>

        <div className="bg-surface-secondary/70 border border-outline-variant rounded-md p-4 sm:p-6 flex items-center justify-center overflow-x-auto">
          {displayMode === 'website' ? (
            badgeStyle === 'compact' ? (
              /* Compact Storefront Strip Preview */
              <div className="w-full max-w-[460px] rounded-lg border border-outline bg-surface-card px-3.5 py-2.5 shadow-sm flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-deep-navy text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-secondary-blue" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold tracking-wider text-primary uppercase">
                      UPI GUARD 2.0 VERIFIED
                    </p>
                    <p className="text-sm font-bold text-on-surface truncate">
                      {merchantProfile.shopName}
                    </p>
                    <p className="text-[11px] text-text-secondary truncate">
                      {badgeMeta[language]} · {merchantProfile.zone} ·{' '}
                      <span className="font-mono">{certId}</span>
                    </p>
                  </div>
                </div>
                <div
                  className={`px-2.5 py-1.5 rounded-md border text-center shrink-0 ${badgeMeta.bgClass} ${badgeMeta.textClass} ${badgeMeta.borderClass}`}
                >
                  <p className="font-headline text-lg font-extrabold leading-none tabular-nums">
                    {activeShopTrust.score}
                  </p>
                  <p className="font-mono text-[9px] font-bold mt-0.5">/ 100</p>
                </div>
              </div>
            ) : (
              /* Full Storefront Card Preview (Light or Deep Navy) */
              <div
                className={`w-full max-w-[460px] rounded-xl border overflow-hidden shadow-sm ${
                  isNavyPreview
                    ? 'bg-deep-navy border-slate-700 text-white'
                    : 'bg-surface-card border-outline text-on-surface'
                }`}
              >
                <div
                  className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold ${
                    isNavyPreview ? 'bg-slate-800 text-white' : 'bg-deep-navy text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-secondary-blue shrink-0" />
                    <span className="tracking-wide text-[11px]">
                      {language === 'ta'
                        ? 'UPI GUARD 2.0 சரிபார்க்கப்பட்ட கடை'
                        : 'UPI GUARD 2.0 VERIFIED MERCHANT'}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-blue-300 tabular-nums">
                    {certId}
                  </span>
                </div>

                <div className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex flex-col gap-1.5">
                    <div>
                      <p className="font-title text-base font-bold truncate">
                        {merchantProfile.shopName}
                      </p>
                      <p
                        className={`text-xs truncate ${
                          isNavyPreview ? 'text-slate-300' : 'text-text-secondary'
                        }`}
                      >
                        {merchantProfile.zone} · {merchantProfile.city} ·{' '}
                        {merchantProfile.category}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded border text-xs font-semibold ${badgeMeta.bgClass} ${badgeMeta.textClass} ${badgeMeta.borderClass}`}
                    >
                      <VerificationSealIcon
                        badge={activeShopTrust.badge}
                        className="w-3.5 h-3.5 shrink-0"
                      />
                      <span>{badgeMeta[language]}</span>
                    </span>
                  </div>

                  <div
                    className={`px-3.5 py-2.5 rounded-lg border text-center shrink-0 min-w-[92px] ${
                      isNavyPreview
                        ? 'bg-slate-800 border-slate-700'
                        : 'bg-surface border-outline-variant'
                    }`}
                  >
                    <p
                      className={`text-[9px] font-bold tracking-wider uppercase ${
                        isNavyPreview ? 'text-slate-400' : 'text-text-secondary'
                      }`}
                    >
                      {t.trustBadges.scoreLabel}
                    </p>
                    <p
                      className={`font-headline text-2xl font-extrabold leading-tight tabular-nums ${
                        isNavyPreview ? 'text-blue-400' : 'text-safe'
                      }`}
                    >
                      {activeShopTrust.score}
                    </p>
                    <p
                      className={`font-mono text-[10px] ${
                        isNavyPreview ? 'text-slate-400' : 'text-text-muted'
                      }`}
                    >
                      / 100
                    </p>
                  </div>
                </div>

                <div
                  className={`px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums ${
                    isNavyPreview
                      ? 'border-slate-800 text-slate-300'
                      : 'border-outline-variant text-text-secondary'
                  }`}
                >
                  <span>
                    {t.trustBadges.accuracyLabel}:{' '}
                    <strong className={isNavyPreview ? 'text-white' : 'text-on-surface'}>
                      {activeShopTrust.accuracyPercent}%
                    </strong>
                  </span>
                  <span>
                    {t.trustBadges.responseLabel}:{' '}
                    <strong className={isNavyPreview ? 'text-white' : 'text-on-surface'}>
                      ~{activeShopTrust.avgResponseMinutes} {t.trustBadges.minsUnit}
                    </strong>
                  </span>
                  <span>Lv {activeShopTrust.level}</span>
                </div>
              </div>
            )
          ) : (
            /* Billing Counter Standee Certificate Preview */
            <div className="w-full max-w-[440px] bg-surface-card border-2 border-deep-navy rounded-md shadow-sm overflow-hidden text-on-surface">
              <div className="bg-deep-navy text-white px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded bg-primary flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-xs font-bold tracking-wide">UPI GUARD 2.0</p>
                    <p className="text-[10px] text-blue-200">
                      {language === 'ta'
                        ? 'அதிகாரப்பூர்வ கடை கவுண்டர் நம்பிக்கைச் சான்றிதழ்'
                        : 'OFFICIAL BILLING COUNTER TRUST CERTIFICATE'}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[10px] text-blue-200 tabular-nums">
                  {certId}
                </span>
              </div>

              <div className="p-5 flex flex-col gap-4">
                <div className="text-center">
                  <h3 className="font-headline text-lg font-bold text-on-surface">
                    {merchantProfile.shopName}
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {merchantProfile.category} · {merchantProfile.zone},{' '}
                    {merchantProfile.city} - {merchantProfile.pinCode}
                  </p>
                </div>

                <div className="bg-surface border border-outline-variant rounded p-3.5 flex items-center gap-4">
                  <div className="px-3.5 py-2.5 rounded bg-safe text-white text-center shrink-0">
                    <p className="font-headline text-2xl font-extrabold leading-none tabular-nums">
                      {activeShopTrust.score}
                    </p>
                    <p className="font-mono text-[9px] font-bold mt-1">
                      TRUST / 100
                    </p>
                  </div>
                  <div className="min-w-0 flex flex-col gap-1">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-on-surface">
                      <VerificationSealIcon
                        badge={activeShopTrust.badge}
                        className="w-4 h-4 text-primary shrink-0"
                      />
                      <span>{badgeMeta[language]}</span>
                    </span>
                    <p className="text-xs text-text-secondary tabular-nums">
                      {t.trustBadges.accuracyLabel}: {activeShopTrust.accuracyPercent}% ·{' '}
                      {t.trustBadges.responseLabel}: ~{activeShopTrust.avgResponseMinutes}{' '}
                      {t.trustBadges.minsUnit}
                    </p>
                    <p className="text-[11px] font-mono text-primary tabular-nums">
                      {t.leaderboard.levelLabel} {activeShopTrust.level} ·{' '}
                      {activeShopTrust.rewardPoints.toLocaleString()} {t.leaderboard.pointsUnit}
                    </p>
                  </div>
                </div>

                <div className="bg-primary-container/35 border border-primary/20 rounded p-3 text-xs text-on-surface-secondary leading-relaxed">
                  {t.trustCertificate.counterPledge}
                </div>

                <div className="flex items-center justify-between gap-4 pt-2 border-t border-outline-variant">
                  <div className="flex items-center gap-3">
                    <svg
                      width="48"
                      height="48"
                      viewBox="0 0 70 70"
                      aria-label="Verification Matrix Seal"
                      className="border border-deep-navy rounded-sm bg-white shrink-0"
                    >
                      {matrixCells.map((cell) => (
                        <rect
                          key={`${cell.row}-${cell.col}`}
                          x={cell.col * 10 + 1}
                          y={cell.row * 10 + 1}
                          width="8"
                          height="8"
                          fill="#0F172A"
                        />
                      ))}
                    </svg>
                    <div className="text-[11px] text-text-secondary">
                      <p className="font-mono font-semibold text-on-surface">
                        {certId}
                      </p>
                      <p>{issuedDate}</p>
                      <p>Helpline: 1930</p>
                    </div>
                  </div>

                  <span className="text-[11px] text-text-muted text-right">
                    {merchantProfile.alertRadiusKm} km Network
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        {displayMode === 'website' ? (
          <>
            <button
              type="button"
              onClick={() => handleCopy('html')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-on-primary-container cursor-pointer whitespace-nowrap"
            >
              {copiedType === 'html' ? (
                <Check className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>
                {copiedType === 'html'
                  ? t.trustCertificate.copiedLabel
                  : t.trustCertificate.copyHtmlBtn}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleCopy('svg')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded border border-outline-variant bg-surface text-on-surface text-xs font-semibold hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
            >
              {copiedType === 'svg' ? (
                <Check className="w-4 h-4 text-safe" />
              ) : (
                <Code2 className="w-4 h-4 text-primary" />
              )}
              <span>{t.trustCertificate.copySvgBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded border border-outline-variant bg-surface text-on-surface text-xs font-semibold hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 text-primary" />
              <span>{t.trustCertificate.downloadSvgBtn}</span>
            </button>

            <button
              type="button"
              disabled={isExportingPng}
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded border border-outline-variant bg-surface text-on-surface text-xs font-semibold hover:bg-surface-secondary cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <ImageIcon className="w-4 h-4 text-primary" />
              <span>{t.trustCertificate.downloadPngBtn}</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>{t.trustCertificate.downloadPdfBtn}</span>
            </button>

            <button
              type="button"
              disabled={isExportingPng}
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded border border-outline-variant bg-surface text-on-surface text-xs font-semibold hover:bg-surface-secondary cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <ImageIcon className="w-4 h-4 text-primary" />
              <span>{t.trustCertificate.downloadPngBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded border border-outline-variant bg-surface text-on-surface text-xs font-semibold hover:bg-surface-secondary cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 text-primary" />
              <span>{t.trustCertificate.downloadSvgBtn}</span>
            </button>
          </>
        )}
      </div>

      {/* Mode-specific helper output */}
      {displayMode === 'website' ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-secondary">
              {t.trustCertificate.snippetHeading}
            </span>
          </div>
          <pre className="bg-surface border border-outline-variant rounded p-3 text-[11px] font-mono text-on-surface-secondary overflow-x-auto max-h-40 leading-relaxed">
            <code>{embedHtml}</code>
          </pre>
        </div>
      ) : (
        <p className="text-xs text-text-secondary bg-surface border border-outline-variant rounded p-3">
          {t.trustCertificate.counterHint}
        </p>
      )}
    </section>
  );
}

export function TrustCertificateModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { language } = useApp();
  const t = getText(language);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.trustCertificate.modalTitle}
      className="fixed inset-0 z-50 bg-deep-navy/60 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-surface-card rounded-lg border border-outline-variant shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between gap-3 shrink-0 bg-surface-card">
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-5 h-5 text-primary shrink-0" />
            <h2 className="font-title text-base font-semibold text-on-surface truncate">
              {t.trustCertificate.modalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded border border-outline-variant flex items-center justify-center text-text-secondary hover:bg-surface-secondary cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto">
          <MerchantTrustCertificateWidget compact />
        </div>
      </div>
    </div>
  );
}
