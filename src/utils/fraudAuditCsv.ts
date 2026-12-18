import { INCIDENT_TYPE_LABELS, STATUS_LABELS } from '../i18n';
import { FraudIncident, Language, MerchantProfile } from '../types';

export function parseInrAmount(amountLabel: string | undefined): number {
  if (!amountLabel) return 0;
  const cleaned = amountLabel.replace(/[^0-9.]/g, '');
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and applies RFC-4180 CSV quoting.
 */
export function sanitizeCsvCell(value: string | number | boolean | undefined | null): string {
  const raw = value === undefined || value === null ? '' : String(value);
  const singleLine = raw.replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(singleLine) ? `'${singleLine}` : singleLine;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildVerifiedAuditCsv(params: {
  incidents: FraudIncident[];
  merchantProfile: MerchantProfile;
  language: Language;
  exportedAt?: Date;
}): { csvContent: string; rowCount: number; totalInr: number } {
  const { incidents, merchantProfile, language } = params;
  const exportedAt = params.exportedAt ?? new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const exportedStamp = `${exportedAt.getFullYear()}-${pad(exportedAt.getMonth() + 1)}-${pad(
    exportedAt.getDate()
  )} ${pad(exportedAt.getHours())}:${pad(exportedAt.getMinutes())} IST`;

  const headers = [
    'Audit_Record_ID',
    'Incident_Date',
    'Incident_Time_IST',
    'Verification_Status',
    'Incident_Category',
    'Scam_Technique',
    'Reported_Amount_Label',
    'Numeric_Amount_INR',
    'Shop_Reference',
    'District_Zone',
    'City_Area',
    'Supporting_Reports',
    'Confidence_Score_Pct',
    'Confidence_Tier',
    'Evidence_Status',
    'Evidence_File',
    'AI_Advisory_Signal',
    'Duplicate_Check',
    'Latest_Reviewer_Audit_Note',
    'Incident_Description',
    'Exported_Timestamp_IST',
  ];

  let totalInr = 0;

  const rows = incidents.map((inc) => {
    const numericAmount = parseInrAmount(inc.amount);
    totalInr += numericAmount;
    const latestReview =
      inc.reviewHistory.length > 0
        ? inc.reviewHistory[inc.reviewHistory.length - 1]
        : null;
    const aiSignal = inc.aiEvidenceAnalysis
      ? `${inc.aiEvidenceAnalysis.confidenceLevel}: ${inc.aiEvidenceAnalysis.suggestedTechnique}`
      : 'Not Run';
    const shopRef = inc.reportedByShop
      ? `${merchantProfile.shopName} (${inc.merchantRef})`
      : inc.merchantRef;

    const cols = [
      inc.id,
      inc.date,
      inc.time,
      STATUS_LABELS[inc.status][language],
      INCIDENT_TYPE_LABELS[inc.type][language],
      inc.scamTechnique,
      inc.amount,
      numericAmount,
      shopRef,
      inc.zone,
      inc.cityArea,
      inc.reportsCount,
      inc.confidenceScore,
      inc.confidenceLabel,
      inc.evidenceStatus,
      inc.evidenceName || 'N/A',
      aiSignal,
      inc.duplicateCheck,
      latestReview ? `${latestReview.timestamp} · ${latestReview.actor}: ${latestReview.note}` : 'Pending initial review',
      inc.description,
      exportedStamp,
    ];

    return cols.map((cell) => sanitizeCsvCell(cell)).join(',');
  });

  // Prepend UTF-8 BOM so Microsoft Excel renders ₹ and Tamil Unicode cleanly
  const csvContent = `\uFEFF${[headers.map(sanitizeCsvCell).join(','), ...rows].join('\r\n')}`;

  return {
    csvContent,
    rowCount: rows.length,
    totalInr,
  };
}

export function downloadVerifiedAuditCsv(params: {
  incidents: FraudIncident[];
  merchantProfile: MerchantProfile;
  language: Language;
  scopeTag?: string;
}): { fileName: string; rowCount: number; totalInr: number } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}`;

  const { csvContent, rowCount, totalInr } = buildVerifiedAuditCsv({
    incidents: params.incidents,
    merchantProfile: params.merchantProfile,
    language: params.language,
    exportedAt: now,
  });

  const slug = params.scopeTag || 'verified_fraud_audit';
  const fileName = `UPI_Guard_${slug}_${stamp}.csv`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { fileName, rowCount, totalInr };
}
