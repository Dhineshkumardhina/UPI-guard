import { jsPDF } from 'jspdf';
import { INCIDENT_TYPE_LABELS } from '../i18n';
import { FraudIncident, MerchantProfile } from '../types';
import { getStaticIllustrativePreviewSvg } from './evidence';

export interface PoliceNotificationMetadata {
  stationName: string;
  jurisdiction: string;
  officerAttention: string;
  stationRefNumber: string;
  preparedBy: string;
  includeEvidenceThumbnail: boolean;
  includeAiAndAudit: boolean;
  includeMerchantContact: boolean;
}

export function suggestPoliceStation(zone: string): {
  stationName: string;
  jurisdiction: string;
} {
  const lower = zone.toLowerCase();
  if (lower.includes('kodambakkam')) {
    return {
      stationName: 'R-2 Kodambakkam Police Station (Law & Order)',
      jurisdiction: 'Greater Chennai Police — West Cyber Crime Wing',
    };
  }
  if (lower.includes('mambalam')) {
    return {
      stationName: 'R-1 Mambalam Police Station (Law & Order)',
      jurisdiction: 'Greater Chennai Police — South Cyber Crime Wing',
    };
  }
  return {
    stationName: 'R-1 Mambalam / T. Nagar Police Station (Law & Order)',
    jurisdiction: 'Greater Chennai Police — South Cyber Crime Wing',
  };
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

async function resolveEvidenceImageForPdf(
  incident: FraudIncident
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  const source =
    incident.evidenceDataUrl ||
    (incident.evidenceName
      ? getStaticIllustrativePreviewSvg(
          incident.title,
          toPdfSafeText(incident.amount),
          incident.evidenceName
        )
      : null);

  if (!source) return null;

  if (source.startsWith('data:image/jpeg')) {
    return { dataUrl: source, format: 'JPEG' };
  }
  if (source.startsWith('data:image/png')) {
    return { dataUrl: source, format: 'PNG' };
  }

  // Convert SVG or WEBP data URL to PNG via canvas for reliable jsPDF embedding
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = source;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 440;
    canvas.height = img.naturalHeight || 260;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return { dataUrl: canvas.toDataURL('image/png'), format: 'PNG' };
  } catch {
    return null;
  }
}

function formatGeneratedTimestamp(date: Date): {
  display: string;
  fileStamp: string;
  refSuffix: string;
} {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  return {
    display: `${y}-${m}-${d} ${hh}:${mm} IST`,
    fileStamp: `${y}${m}${d}_${hh}${mm}`,
    refSuffix: `${y}${m}${d}-${hh}${mm}`,
  };
}

export async function exportVerifiedPolicePdf(params: {
  incidents: FraudIncident[];
  merchantProfile: MerchantProfile;
  metadata: PoliceNotificationMetadata;
}): Promise<{ fileName: string; documentRef: string; count: number }> {
  const verified = params.incidents.filter((i) => i.status === 'verified');
  if (verified.length === 0) {
    throw new Error(
      'Only human-verified incidents can be exported for local police station notification.'
    );
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 20;

  const now = new Date();
  const { display: generatedAt, fileStamp, refSuffix } = formatGeneratedTimestamp(now);
  const documentRef =
    verified.length === 1
      ? `UG-POL-${verified[0].id.replace(/[^A-Z0-9-]/gi, '')}`
      : `UG-POL-BATCH-${refSuffix}`;

  let y = 0;

  const drawTopHeader = (isContinuation: boolean) => {
    doc.setFillColor(15, 23, 42); // #0F172A Deep Navy
    doc.rect(0, 0, pageWidth, isContinuation ? 18 : 30, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isContinuation ? 11 : 15);
    doc.text('UPI GUARD 2.0', margin, isContinuation ? 11 : 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isContinuation ? 8 : 8.5);
    doc.setTextColor(148, 163, 184); // #94A3B8
    doc.text(
      'COLLABORATIVE HYPERLOCAL FRAUD INTELLIGENCE NETWORK  |  POLICE STATION NOTIFICATION DOSSIER',
      margin,
      isContinuation ? 15 : 18
    );

    if (!isContinuation) {
      doc.setFontSize(8);
      doc.setTextColor(226, 232, 240);
      doc.text(`Document Ref: ${toPdfSafeText(documentRef)}`, margin, 25);
      doc.text(`Generated: ${generatedAt}`, pageWidth - margin, 25, { align: 'right' });

      // Status pill in header right
      doc.setFillColor(220, 38, 38); // #DC2626
      doc.roundedRect(pageWidth - margin - 42, 7, 42, 6.5, 1.5, 1.5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text('HUMAN-VERIFIED', pageWidth - margin - 21, 11.4, { align: 'center' });
    }
    y = isContinuation ? 24 : 36;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      drawTopHeader(true);
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(12);
    doc.setFillColor(241, 245, 249); // #F1F5F9
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setDrawColor(37, 99, 235); // #2563EB accent bar
    doc.setLineWidth(0.8);
    doc.line(margin, y, margin, y + 7);
    doc.setLineWidth(0.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(toPdfSafeText(title), margin + 3.5, y + 4.8);
    y += 10;
  };

  drawTopHeader(false);

  // 1. Station Addressee & Filing Metadata Card
  drawSectionHeading('1. LOCAL POLICE STATION & NOTIFICATION ROUTING');
  const metaStartY = y;
  const colW = contentWidth / 2 - 2;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, metaStartY, contentWidth, 31, 1.5, 1.5, 'FD');

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 116, 139);
  doc.text('ADDRESSED TO (LOCAL STATION)', margin + 3.5, metaStartY + 5);
  doc.text('FILING & HELPLINE REFERENCE', margin + colW + 6, metaStartY + 5);

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  const stationLines = doc.splitTextToSize(
    toPdfSafeText(params.metadata.stationName || 'Local Law & Order Police Station'),
    colW - 4
  );
  doc.text(stationLines.slice(0, 2), margin + 3.5, metaStartY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Attn: ${toPdfSafeText(params.metadata.officerAttention || 'Station House Officer (SHO)')}`,
    margin + 3.5,
    metaStartY + 19.5
  );
  doc.text(
    toPdfSafeText(params.metadata.jurisdiction || 'Cyber Crime Wing'),
    margin + 3.5,
    metaStartY + 24.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `CSR / Station Ref: ${toPdfSafeText(params.metadata.stationRefNumber || 'For Station Entry / CSR')}`,
    margin + colW + 6,
    metaStartY + 10
  );
  doc.text(
    `Prepared By: ${toPdfSafeText(params.metadata.preparedBy || 'Authorized Reviewer')}`,
    margin + colW + 6,
    metaStartY + 15
  );
  doc.text(
    `Verified Incidents Included: ${verified.length}`,
    margin + colW + 6,
    metaStartY + 20
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(220, 38, 38);
  doc.text(
    'Cyber Fraud Helpline: 1930  |  cybercrime.gov.in',
    margin + colW + 6,
    metaStartY + 25.5
  );

  y = metaStartY + 35;

  // 2. Merchant / Network Contact Card
  drawSectionHeading('2. REPORTING NETWORK & COMPLAINANT CONTACT');
  const contactH = params.metadata.includeMerchantContact ? 19 : 13;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentWidth, contactH, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);

  if (params.metadata.includeMerchantContact) {
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Reporting Merchant: ${toPdfSafeText(params.merchantProfile.shopName)} (Proprietor: ${toPdfSafeText(params.merchantProfile.fullName)})`,
      margin + 3.5,
      y + 5.5
    );
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Contact Phone: ${toPdfSafeText(params.merchantProfile.phone)}   |   Category: ${toPdfSafeText(params.merchantProfile.category)}`,
      margin + 3.5,
      y + 10.5
    );
    doc.text(
      `Premises: ${toPdfSafeText(params.merchantProfile.address)}, ${toPdfSafeText(params.merchantProfile.city)}, ${toPdfSafeText(params.merchantProfile.state)} - ${toPdfSafeText(params.merchantProfile.pinCode)}`,
      margin + 3.5,
      y + 15.5
    );
  } else {
    doc.text(
      `Source Network: UPI Guard 2.0 Hyperlocal Merchant Network (${toPdfSafeText(params.merchantProfile.zone)}, ${toPdfSafeText(params.merchantProfile.city)})`,
      margin + 3.5,
      y + 5.2
    );
    doc.setTextColor(71, 85, 105);
    doc.text(
      'Privacy Protection Mode: Exact shop phone/street masked; formal shopkeeper statement available on police request.',
      margin + 3.5,
      y + 10
    );
  }
  y += contactH + 5;

  // 3. Verified Incident Dossiers
  for (let idx = 0; idx < verified.length; idx++) {
    const inc = verified[idx];
    const sectionLabel =
      verified.length > 1
        ? `3.${idx + 1} VERIFIED INCIDENT RECORD — ${inc.id}`
        : `3. VERIFIED INCIDENT INTELLIGENCE SUMMARY — ${inc.id}`;

    drawSectionHeading(sectionLabel);

    // Sub-banner with ID, Type & Confidence
    ensureSpace(38);
    doc.setFillColor(255, 237, 234); // Soft crimson tint
    doc.setDrawColor(252, 165, 165);
    doc.roundedRect(margin, y, contentWidth, 9.5, 1.2, 1.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(153, 27, 27);
    doc.text(
      `${toPdfSafeText(inc.id)}  -  ${toPdfSafeText(INCIDENT_TYPE_LABELS[inc.type].en)}`,
      margin + 3.5,
      y + 6.2
    );
    doc.setFontSize(8);
    doc.text(
      `Confidence Signal: ${inc.confidenceScore}/100 (${inc.confidenceLabel})`,
      pageWidth - margin - 3.5,
      y + 6.2,
      { align: 'right' }
    );
    y += 12;

    // 2-Column Metadata Grid (4 rows)
    const rows: [string, string, string, string][] = [
      ['Date & Time (IST)', `${inc.date} at ${inc.time}`, 'Reported Amount', toPdfSafeText(inc.amount)],
      ['Approx. Zone (~300 m)', toPdfSafeText(inc.zone), 'City / Locality', toPdfSafeText(inc.cityArea)],
      ['Modus Operandi', toPdfSafeText(inc.scamTechnique), 'Supporting Reports', `${inc.reportsCount} independent shop(s)`],
      ['Merchant Cluster Ref', toPdfSafeText(inc.merchantRef), 'Duplicate Check', toPdfSafeText(inc.duplicateCheck)],
    ];

    const halfW = contentWidth / 2;
    const rowH = 9.5;
    ensureSpace(rows.length * rowH + 6);
    doc.setDrawColor(226, 232, 240);

    rows.forEach(([l1, v1, l2, v2], rIdx) => {
      const ry = y + rIdx * rowH;
      doc.setFillColor(rIdx % 2 === 0 ? 255 : 248, rIdx % 2 === 0 ? 255 : 250, rIdx % 2 === 0 ? 255 : 252);
      doc.rect(margin, ry, contentWidth, rowH, 'FD');
      doc.line(margin + halfW, ry, margin + halfW, ry + rowH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(l1.toUpperCase(), margin + 2.5, ry + 3.4);
      doc.text(l2.toUpperCase(), margin + halfW + 2.5, ry + 3.4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(v1.slice(0, 42), margin + 2.5, ry + 7.6);
      doc.text(v2.slice(0, 42), margin + halfW + 2.5, ry + 7.6);
    });
    y += rows.length * rowH + 4;

    // Incident Narrative Box
    const descLines = doc.splitTextToSize(toPdfSafeText(inc.description), contentWidth - 7);
    const descH = Math.max(14, descLines.length * 4.3 + 8);
    ensureSpace(descH + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, contentWidth, descH, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('INCIDENT SUMMARY & COUNTER OBSERVATIONS', margin + 3.5, y + 4.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(descLines, margin + 3.5, y + 9.5);
    y += descH + 4;

    // Intelligence & Verification Signals
    if (inc.advisoryNotes.length > 0) {
      const wrappedBullets = inc.advisoryNotes.map((n) =>
        doc.splitTextToSize(`- ${toPdfSafeText(n)}`, contentWidth - 8)
      );
      const totalLines = wrappedBullets.reduce((acc, arr) => acc + arr.length, 0);
      const sigH = totalLines * 4.1 + 9;
      ensureSpace(sigH + 3);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, y, contentWidth, sigH, 1.2, 1.2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(37, 99, 235);
      doc.text('VERIFICATION & CORROBORATION SIGNALS', margin + 3.5, y + 4.8);

      let sy = y + 9.2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      wrappedBullets.forEach((lines) => {
        doc.text(lines, margin + 4, sy);
        sy += lines.length * 4.1;
      });
      y += sigH + 4;
    }

    // Optional AI Advisory Analysis
    if (params.metadata.includeAiAndAudit && inc.aiEvidenceAnalysis) {
      const ai = inc.aiEvidenceAnalysis;
      const summaryLines = doc.splitTextToSize(
        `AI Summary (${ai.confidenceLevel} Advisory): ${toPdfSafeText(ai.summary)}`,
        contentWidth - 8
      );
      const cues = ai.tamperingCues.slice(0, 4).map((c) => `* ${toPdfSafeText(c)}`);
      const cueLines = cues.flatMap((c) => doc.splitTextToSize(c, contentWidth - 10));
      const aiH = (summaryLines.length + cueLines.length) * 4 + 15;
      ensureSpace(aiH + 3);

      doc.setFillColor(239, 246, 255); // soft info tint
      doc.setDrawColor(147, 197, 253);
      doc.roundedRect(margin, y, contentWidth, aiH, 1.2, 1.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 64, 175);
      doc.text(
        `AI EVIDENCE INSPECTION (ADVISORY ONLY)  |  CREDENTIAL SCREEN: ${ai.sensitiveDataDetected ? 'SENSITIVE DATA FLAGGED' : 'NO PIN/OTP DETECTED'}`,
        margin + 3.5,
        y + 5
      );

      let ay = y + 9.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(summaryLines, margin + 3.5, ay);
      ay += summaryLines.length * 4 + 1.5;

      doc.setTextColor(51, 65, 85);
      cueLines.forEach((line) => {
        doc.text(line, margin + 5, ay);
        ay += 3.9;
      });
      y += aiH + 4;
    }

    // Optional Evidence Thumbnail
    if (params.metadata.includeEvidenceThumbnail && (inc.evidenceDataUrl || inc.evidenceName)) {
      const resolvedImg = await resolveEvidenceImageForPdf(inc);
      if (resolvedImg) {
        const boxH = 54;
        ensureSpace(boxH + 4);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(margin, y, contentWidth, boxH, 1.2, 1.2, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(
          `SUBMITTED EVIDENCE ATTACHMENT (${toPdfSafeText(inc.evidenceName || 'uploaded_screenshot.jpg')})`,
          margin + 3.5,
          y + 5
        );

        try {
          const props = doc.getImageProperties(resolvedImg.dataUrl);
          const maxImgW = 68;
          const maxImgH = 42;
          const scale = Math.min(maxImgW / props.width, maxImgH / props.height);
          const imgW = props.width * scale;
          const imgH = props.height * scale;
          doc.addImage(resolvedImg.dataUrl, resolvedImg.format, margin + 3.5, y + 8, imgW, imgH);

          const textX = margin + 3.5 + imgW + 6;
          const textW = contentWidth - imgW - 13;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(22, 163, 74); // #16A34A
          doc.text('SENSITIVE DATA REDACTION POLICY', textX, y + 13);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.8);
          doc.setTextColor(71, 85, 105);
          const policyLines = doc.splitTextToSize(
            'UPI Guard never collects UPI PINs, banking OTPs, or netbanking passwords. Original uncompressed receipt or merchant bank statement SMS can be produced by the complainant on police request.',
            textW
          );
          doc.text(policyLines, textX, y + 18);
        } catch {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.text(
            `Evidence file logged: ${toPdfSafeText(inc.evidenceName || 'Attached screenshot')}`,
            margin + 3.5,
            y + 14
          );
        }
        y += boxH + 4;
      }
    }

    // Optional Human Verification Audit Trail
    if (params.metadata.includeAiAndAudit && inc.reviewHistory.length > 0) {
      const historyH = inc.reviewHistory.length * 5.5 + 10;
      ensureSpace(historyH + 4);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, y, contentWidth, historyH, 1.2, 1.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('HUMAN REVIEW & AUDIT CHAIN', margin + 3.5, y + 4.8);

      let hy = y + 9.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      inc.reviewHistory.forEach((h) => {
        doc.setTextColor(71, 85, 105);
        doc.text(toPdfSafeText(h.timestamp), margin + 3.5, hy);
        doc.setTextColor(15, 23, 42);
        const entry = `${toPdfSafeText(h.actor)}: ${toPdfSafeText(h.note)}`;
        doc.text(entry.slice(0, 92), margin + 32, hy);
        hy += 5.2;
      });
      y += historyH + 6;
    }
  }

  // Disclaimer & Sign-off Block
  ensureSpace(28);
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y, contentWidth, 24, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('CERTIFICATION & PRIVACY NOTICE FOR LAW ENFORCEMENT', margin + 3.5, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const legalLines = doc.splitTextToSize(
    'This summary was generated by UPI Guard 2.0 following human reviewer verification of independent neighbourhood merchant reports. Algorithmic confidence scores and AI cues are strictly advisory aids. Exact merchant identities and customer details remain privacy-protected unless disclosed directly for formal FIR / CSR filing.',
    contentWidth - 7
  );
  doc.text(legalLines, margin + 3.5, y + 10);

  // Add page footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `UPI Guard 2.0 Police Notification Summary  |  Ref: ${toPdfSafeText(documentRef)}  |  National Cyber Helpline: 1930`,
      margin,
      pageHeight - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  const fileName =
    verified.length === 1
      ? `UPI_Guard_Police_Report_${verified[0].id}_${fileStamp}.pdf`
      : `UPI_Guard_Verified_Police_Dossier_${fileStamp}.pdf`;

  doc.save(fileName);

  return {
    fileName,
    documentRef,
    count: verified.length,
  };
}
