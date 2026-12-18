import { jsPDF } from 'jspdf';
import { Language, MerchantProfile } from '../types';
import { BADGE_META, ComputedMerchantTrust } from './trustScore';

export type CertificateBadgeStyle = 'light' | 'navy' | 'compact';

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toPdfSafeText(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getMerchantCertificateId(profile: MerchantProfile): string {
  const digits = (profile.phone || '9840122419').replace(/\D/g, '');
  const tail = digits.slice(-4).padStart(4, '4');
  const pin = (profile.pinCode || '600017').replace(/\D/g, '').slice(0, 6) || '600017';
  return `UG-CERT-${pin}-${tail}`;
}

export function getCertificateIssuedDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function getTierAccentHex(trust: ComputedMerchantTrust): {
  bg: string;
  fg: string;
  border: string;
} {
  if (trust.badge === 'sentinel_gold') {
    return { bg: '#FEF3C7', fg: '#92400E', border: '#F59E0B' };
  }
  if (trust.badge === 'verified_guardian') {
    return { bg: '#DCFCE7', fg: '#166534', border: '#16A34A' };
  }
  if (trust.badge === 'fast_responder') {
    return { bg: '#E0F2FE', fg: '#075985', border: '#0EA5E9' };
  }
  return { bg: '#F1F5F9', fg: '#334155', border: '#94A3B8' };
}

export function buildTrustBadgeSvg(params: {
  profile: MerchantProfile;
  trust: ComputedMerchantTrust;
  language: Language;
  style: CertificateBadgeStyle;
  issuedDate?: string;
}): string {
  const { profile, trust, language, style } = params;
  const certId = escapeXml(getMerchantCertificateId(profile));
  const shopName = escapeXml(profile.shopName);
  const zoneCity = escapeXml(`${profile.zone} · ${profile.city}`);
  const badgeLabel = escapeXml(BADGE_META[trust.badge][language]);
  const issuedDate = escapeXml(params.issuedDate ?? getCertificateIssuedDate());
  const accent = getTierAccentHex(trust);

  const labelScore = language === 'ta' ? 'நம்பிக்கை மதிப்பெண்' : 'TRUST SCORE';
  const labelAccuracy = language === 'ta' ? 'துல்லியம்' : 'ACCURACY';
  const labelSpeed = language === 'ta' ? 'பதில்' : 'RESPONSE';
  const labelVerified =
    language === 'ta'
      ? 'UPI Guard 2.0 சரிபார்க்கப்பட்ட கடை'
      : 'UPI GUARD 2.0 VERIFIED MERCHANT';

  if (style === 'compact') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="88" viewBox="0 0 460 88" role="img" aria-label="${shopName} UPI Guard Trust Certificate">
  <rect x="1" y="1" width="458" height="86" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
  <rect x="12" y="16" width="56" height="56" rx="10" fill="#0F172A"/>
  <path d="M40 27 L54 33 V44 C54 53 48 60 40 63 C32 60 26 53 26 44 V33 Z" fill="#2563EB"/>
  <path d="M34 45 L38.5 49.5 L47 40.5" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="82" y="29" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="10" font-weight="700" letter-spacing="0.06em" fill="#2563EB">${labelVerified}</text>
  <text x="82" y="49" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="15" font-weight="700" fill="#0F172A">${shopName}</text>
  <text x="82" y="67" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="11" fill="#64748B">${badgeLabel} · ${zoneCity} · ${certId}</text>
  <rect x="372" y="18" width="74" height="52" rx="8" fill="${accent.bg}" stroke="${accent.border}" stroke-width="1"/>
  <text x="409" y="45" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="21" font-weight="800" fill="${accent.fg}">${trust.score}</text>
  <text x="409" y="60" text-anchor="middle" font-family="monospace" font-size="9" font-weight="700" fill="${accent.fg}">/ 100</text>
</svg>`;
  }

  const isNavy = style === 'navy';
  const cardFill = isNavy ? '#0F172A' : '#FFFFFF';
  const cardStroke = isNavy ? '#1E293B' : '#CBD5E1';
  const headerFill = isNavy ? '#1E293B' : '#0F172A';
  const primaryText = isNavy ? '#F8FAFC' : '#0F172A';
  const secondaryText = isNavy ? '#CBD5E1' : '#64748B';
  const boxFill = isNavy ? '#1E293B' : '#F8FAFC';
  const boxStroke = isNavy ? '#334155' : '#E2E8F0';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="216" viewBox="0 0 460 216" role="img" aria-label="${shopName} UPI Guard Trust Certificate">
  <rect x="1" y="1" width="458" height="214" rx="12" fill="${cardFill}" stroke="${cardStroke}" stroke-width="1.5"/>
  <path d="M1 13 C1 6.4 6.4 1 13 1 H447 C453.6 1 459 6.4 459 13 V48 H1 Z" fill="${headerFill}"/>
  <circle cx="26" cy="24.5" r="12" fill="#2563EB"/>
  <path d="M26 16.5 L33 19.5 V25 C33 29.8 30 33.4 26 35 C22 33.4 19 29.8 19 25 V19.5 Z" fill="#FFFFFF" opacity="0.22"/>
  <path d="M22.2 25 L24.9 27.7 L30.2 22.3" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="46" y="28" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="11.5" font-weight="700" letter-spacing="0.06em" fill="#FFFFFF">${labelVerified}</text>
  <text x="442" y="28" text-anchor="end" font-family="monospace" font-size="10" font-weight="600" fill="#93C5FD">${certId}</text>

  <text x="20" y="76" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="18" font-weight="700" fill="${primaryText}">${shopName}</text>
  <text x="20" y="96" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="12" fill="${secondaryText}">${zoneCity} · ${escapeXml(profile.category)}</text>

  <rect x="20" y="109" width="232" height="26" rx="6" fill="${accent.bg}" stroke="${accent.border}" stroke-width="1"/>
  <text x="32" y="126" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="11.5" font-weight="700" fill="${accent.fg}">${badgeLabel}</text>

  <rect x="336" y="64" width="106" height="72" rx="10" fill="${boxFill}" stroke="${boxStroke}" stroke-width="1.2"/>
  <text x="389" y="82" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="9" font-weight="700" letter-spacing="0.06em" fill="${secondaryText}">${labelScore}</text>
  <text x="389" y="114" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="28" font-weight="800" fill="${isNavy ? '#60A5FA' : '#16A34A'}">${trust.score}</text>
  <text x="389" y="128" text-anchor="middle" font-family="monospace" font-size="10" fill="${secondaryText}">OUT OF 100</text>

  <line x1="20" y1="150" x2="440" y2="150" stroke="${boxStroke}" stroke-width="1"/>

  <text x="20" y="170" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="10" font-weight="600" fill="${secondaryText}">${labelAccuracy}</text>
  <text x="20" y="188" font-family="monospace" font-size="14" font-weight="700" fill="${primaryText}">${trust.accuracyPercent}%</text>

  <text x="140" y="170" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="10" font-weight="600" fill="${secondaryText}">${labelSpeed}</text>
  <text x="140" y="188" font-family="monospace" font-size="14" font-weight="700" fill="${primaryText}">~${trust.avgResponseMinutes} min</text>

  <text x="260" y="170" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="10" font-weight="600" fill="${secondaryText}">PROTECTOR LEVEL</text>
  <text x="260" y="188" font-family="monospace" font-size="14" font-weight="700" fill="${primaryText}">Lv ${trust.level} · ${trust.verificationsTotal} verified</text>

  <text x="440" y="203" text-anchor="end" font-family="monospace" font-size="9.5" fill="${secondaryText}">Verified ${issuedDate}</text>
</svg>`;
}

export function buildWebsiteEmbedHtml(params: {
  profile: MerchantProfile;
  trust: ComputedMerchantTrust;
  language: Language;
  style: CertificateBadgeStyle;
  issuedDate?: string;
}): string {
  const { profile, trust, language, style } = params;
  const certId = escapeXml(getMerchantCertificateId(profile));
  const shopName = escapeXml(profile.shopName);
  const zoneCity = escapeXml(`${profile.zone}, ${profile.city}`);
  const badgeLabel = escapeXml(BADGE_META[trust.badge][language]);
  const issuedDate = escapeXml(params.issuedDate ?? getCertificateIssuedDate());
  const isNavy = style === 'navy';
  const accent = getTierAccentHex(trust);

  if (style === 'compact') {
    return `<!-- UPI Guard 2.0 Verified Merchant Trust Badge -->
<div role="region" aria-label="UPI Guard Verified Merchant Trust Certificate" style="display:inline-flex;align-items:center;gap:12px;padding:10px 14px;border:1px solid #CBD5E1;border-radius:10px;background:#FFFFFF;font-family:system-ui,-apple-system,sans-serif;color:#0F172A;max-width:440px;">
  <div style="width:38px;height:38px;border-radius:8px;background:#0F172A;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px;flex-shrink:0;">UG</div>
  <div style="min-width:0;">
    <div style="font-size:10px;font-weight:700;letter-spacing:0.05em;color:#2563EB;">UPI GUARD 2.0 VERIFIED</div>
    <div style="font-size:14px;font-weight:700;line-height:1.25;">${shopName}</div>
    <div style="font-size:11px;color:#64748B;">${badgeLabel} · ${zoneCity} · ${certId}</div>
  </div>
  <div style="margin-left:auto;padding:6px 10px;border-radius:8px;background:${accent.bg};border:1px solid ${accent.border};color:${accent.fg};text-align:center;flex-shrink:0;">
    <div style="font-size:16px;font-weight:800;line-height:1;">${trust.score}</div>
    <div style="font-size:9px;font-weight:700;">/100</div>
  </div>
</div>`;
  }

  return `<!-- UPI Guard 2.0 Verified Merchant Trust Certificate Widget -->
<div role="region" aria-label="UPI Guard Verified Merchant Trust Certificate" style="max-width:420px;border:1px solid ${isNavy ? '#1E293B' : '#CBD5E1'};border-radius:12px;overflow:hidden;background:${isNavy ? '#0F172A' : '#FFFFFF'};color:${isNavy ? '#F8FAFC' : '#0F172A'};font-family:system-ui,-apple-system,sans-serif;box-shadow:0 2px 10px rgba(15,23,42,0.08);">
  <div style="background:${isNavy ? '#1E293B' : '#0F172A'};color:#FFFFFF;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:700;letter-spacing:0.04em;">
    <span>UPI GUARD 2.0 VERIFIED MERCHANT</span>
    <span style="font-family:monospace;color:#93C5FD;">${certId}</span>
  </div>
  <div style="padding:16px;display:flex;align-items:center;justify-content:space-between;gap:14px;">
    <div>
      <div style="font-size:16px;font-weight:700;line-height:1.3;">${shopName}</div>
      <div style="font-size:12px;color:${isNavy ? '#CBD5E1' : '#64748B'};margin-top:2px;">${zoneCity}</div>
      <div style="display:inline-block;margin-top:8px;padding:4px 10px;border-radius:6px;background:${accent.bg};border:1px solid ${accent.border};color:${accent.fg};font-size:11px;font-weight:700;">${badgeLabel}</div>
    </div>
    <div style="min-width:84px;padding:10px 12px;border-radius:10px;background:${isNavy ? '#1E293B' : '#F8FAFC'};border:1px solid ${isNavy ? '#334155' : '#E2E8F0'};text-align:center;">
      <div style="font-size:9px;font-weight:700;color:${isNavy ? '#94A3B8' : '#64748B'};letter-spacing:0.05em;">TRUST SCORE</div>
      <div style="font-size:24px;font-weight:800;color:${isNavy ? '#60A5FA' : '#16A34A'};line-height:1.15;">${trust.score}</div>
      <div style="font-size:10px;color:${isNavy ? '#94A3B8' : '#64748B'};font-family:monospace;">/ 100</div>
    </div>
  </div>
  <div style="padding:10px 16px;border-top:1px solid ${isNavy ? '#1E293B' : '#E2E8F0'};display:flex;justify-content:space-between;font-size:11px;color:${isNavy ? '#CBD5E1' : '#475569'};font-family:monospace;">
    <span>Accuracy: ${trust.accuracyPercent}%</span>
    <span>Speed: ~${trust.avgResponseMinutes}m</span>
    <span>${issuedDate}</span>
  </div>
</div>`;
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTrustBadgeSvg(params: {
  profile: MerchantProfile;
  trust: ComputedMerchantTrust;
  language: Language;
  style: CertificateBadgeStyle;
}): string {
  const svg = buildTrustBadgeSvg(params);
  const certId = getMerchantCertificateId(params.profile).toLowerCase();
  const fileName = `upi-guard-trust-badge-${certId}.svg`;
  triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), fileName);
  return fileName;
}

export async function downloadTrustBadgePng(params: {
  profile: MerchantProfile;
  trust: ComputedMerchantTrust;
  language: Language;
  style: CertificateBadgeStyle;
}): Promise<string> {
  const svg = buildTrustBadgeSvg(params);
  const certId = getMerchantCertificateId(params.profile).toLowerCase();
  const fileName = `upi-guard-trust-badge-${certId}.png`;
  const width = 460;
  const height = params.style === 'compact' ? 88 : 216;
  const scale = 2;

  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to render badge PNG'));
      el.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PNG encode failed'));
      }, 'image/png');
    });

    triggerBlobDownload(pngBlob, fileName);
    return fileName;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export function exportTrustCertificatePdf(params: {
  profile: MerchantProfile;
  trust: ComputedMerchantTrust;
}): { fileName: string; certificateId: string } {
  const { profile, trust } = params;
  const certId = getMerchantCertificateId(profile);
  const issuedDate = getCertificateIssuedDate();
  const badgeEn = BADGE_META[trust.badge].en;

  // A5 portrait counter standee certificate (148 x 210 mm)
  const doc = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'portrait' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;

  // Outer double border frame
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.rect(6, 6, pageW - 12, 198);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.rect(8, 8, pageW - 16, 194);

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(8, 8, pageW - 16, 30, 'F');

  doc.setFillColor(37, 99, 235);
  doc.roundedRect(margin + 2, 14, 14, 14, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('UG', margin + 9, 23, { align: 'center' });

  doc.setFontSize(12);
  doc.text('UPI GUARD 2.0', margin + 20, 19.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(191, 219, 254);
  doc.text('COLLABORATIVE HYPERLOCAL FRAUD INTELLIGENCE NETWORK', margin + 20, 24.5);
  doc.text(`VERIFIED MERCHANT COUNTER CERTIFICATE  |  ${certId}`, margin + 20, 30.5);

  // Title & Shop Info
  let y = 48;
  doc.setTextColor(37, 99, 235);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('OFFICIAL BILLING COUNTER TRUST CREDENTIAL', pageW / 2, y, {
    align: 'center',
  });

  y += 8;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(17);
  const shopLines = doc.splitTextToSize(toPdfSafeText(profile.shopName), pageW - margin * 2);
  doc.text(shopLines, pageW / 2, y, { align: 'center' });
  y += shopLines.length * 6.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    toPdfSafeText(`${profile.category}  |  ${profile.zone}, ${profile.city} - ${profile.pinCode}`),
    pageW / 2,
    y,
    { align: 'center' }
  );

  // Trust Score Spotlight Box
  y += 9;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, pageW - margin * 2, 42, 3, 3, 'FD');

  // Left score circle
  const badgeColor: [number, number, number] =
    trust.badge === 'sentinel_gold'
      ? [217, 119, 6]
      : trust.badge === 'verified_guardian'
        ? [22, 163, 74]
        : [37, 99, 235];
  doc.setFillColor(badgeColor[0], badgeColor[1], badgeColor[2]);
  doc.roundedRect(margin + 6, y + 6, 36, 30, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(`${trust.score}`, margin + 24, y + 21, { align: 'center' });
  doc.setFontSize(7.5);
  doc.text('TRUST / 100', margin + 24, y + 29, { align: 'center' });

  // Right badge details
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.text(toPdfSafeText(badgeEn.toUpperCase()), margin + 48, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Protector Level ${trust.level} (${toPdfSafeText(trust.levelLabelEn)})`,
    margin + 48,
    y + 21
  );
  doc.text(
    `Reporting Accuracy: ${trust.accuracyPercent}%   |   Avg Speed: ~${trust.avgResponseMinutes} min`,
    margin + 48,
    y + 27.5
  );
  doc.text(
    `Verified Contributions: ${trust.verificationsTotal}   |   Reward Points: ${trust.rewardPoints} pts`,
    margin + 48,
    y + 33.5
  );

  // Customer Verification Advisory Banner
  y += 50;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(margin, y, pageW - margin * 2, 31, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 64, 175);
  doc.text('CUSTOMER & COUNTER PAYMENT POLICY', margin + 5, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  const policyLines = doc.splitTextToSize(
    'This merchant participates in UPI Guard 2.0 real-time scam alerting. All UPI transfers are confirmed on our registered merchant bank app or soundbox prior to dispatch. Fake payment screenshots are immediately reported to nearby shops and local authorities.',
    pageW - margin * 2 - 10
  );
  doc.text(policyLines, margin + 5, y + 14.5);

  // Bottom Verification Seal Matrix + Metadata
  y += 40;
  const qrSize = 22;
  const qrX = margin;
  const qrY = y;
  doc.setDrawColor(15, 23, 42);
  doc.setFillColor(255, 255, 255);
  doc.rect(qrX, qrY, qrSize, qrSize, 'FD');

  // Deterministic verification matrix pattern based on certificate ID
  const seedSum = certId
    .split('')
    .reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 3), 0);
  const cell = qrSize / 7;
  doc.setFillColor(15, 23, 42);
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 7; col++) {
      const isCorner =
        (row < 2 && col < 2) || (row < 2 && col > 4) || (row > 4 && col < 2);
      const hashBit = ((seedSum + row * 11 + col * 17) % 3) !== 0;
      if (isCorner || hashBit) {
        doc.rect(qrX + col * cell + 0.3, qrY + row * cell + 0.3, cell - 0.6, cell - 0.6, 'F');
      }
    }
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(`Verification Serial: ${certId}`, qrX + qrSize + 6, qrY + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Issued Date: ${issuedDate}   |   Alert Radius: ${profile.alertRadiusKm} km`, qrX + qrSize + 6, qrY + 12);
  doc.text(`Authorized Proprietor: ${toPdfSafeText(profile.fullName)}`, qrX + qrSize + 6, qrY + 17.5);
  doc.text('Cyber Crime Helpline: 1930  |  cybercrime.gov.in', qrX + qrSize + 6, qrY + 22.5);

  // Footer strip
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, 192, pageW - margin, 192);
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Place beside UPI QR standee at billing counter. Valid while shop maintains active network status.',
    pageW / 2,
    197,
    { align: 'center' }
  );

  const fileName = `UPI_Guard_Counter_Certificate_${certId}.pdf`;
  doc.save(fileName);
  return { fileName, certificateId: certId };
}
