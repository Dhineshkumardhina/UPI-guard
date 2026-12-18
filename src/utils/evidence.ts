import { EvidenceAiAnalysis } from '../types';

export async function readAndCompressEvidenceImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only PNG, JPG, or WEBP image screenshots support preview and AI check.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('File is larger than 10 MB. Please choose a smaller screenshot.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to decode image for preview.'));
    el.src = rawDataUrl;
  });

  const maxDim = 960;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', 0.84);
}

export async function analyzeEvidenceImage(params: {
  imageDataUrl: string;
  notes?: string;
  amount?: string;
}): Promise<EvidenceAiAnalysis> {
  const response = await fetch('/api/analyze-evidence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageDataUrl: params.imageDataUrl,
      notes: params.notes,
      amount: params.amount,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    analysis?: EvidenceAiAnalysis;
    error?: string;
  };

  if (!response.ok || !data.analysis) {
    throw new Error(data.error || 'Unable to complete AI receipt check.');
  }

  return data.analysis;
}

export function createSampleReceiptDataUrl(
  variant: 'edited_success' | 'no_credit_sms' = 'edited_success'
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Clean background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 440, 560);

  // Header bar (intentionally cropped/generic look for testing tampering cues)
  ctx.fillStyle = variant === 'edited_success' ? '#16A34A' : '#F59E0B';
  ctx.fillRect(0, 0, 440, 148);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(
    variant === 'edited_success' ? 'PAYMENT SUCCESSFUL' : 'TRANSACTION PENDING',
    28,
    54
  );

  // Intentionally mismatched baseline & font size on rupee amount for AI inspection demo
  ctx.font = 'bold 42px serif';
  ctx.fillText(variant === 'edited_success' ? '₹ 240' : '₹ 580', 28, 108);

  ctx.font = '12px monospace';
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText('17 Dec 2026, 06:53 PM  [SAMPLE]', 28, 132);

  // Card body
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(20, 170, 400, 320);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(20, 170, 400, 320);

  ctx.fillStyle = '#475569';
  ctx.font = '12px sans-serif';
  ctx.fillText('Paid To (Merchant)', 40, 204);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Sri Murugan Tea & Snacks', 40, 228);

  ctx.fillStyle = '#475569';
  ctx.font = '12px sans-serif';
  ctx.fillText('UPI Transaction ID / UTR', 40, 272);
  ctx.fillStyle = '#0F172A';
  ctx.font = '14px monospace';
  ctx.fillText(
    variant === 'edited_success' ? '4321-XXXX-0011 (Unverified)' : 'PENDING-REF-9910',
    40,
    294
  );

  ctx.fillStyle = '#475569';
  ctx.font = '12px sans-serif';
  ctx.fillText('Merchant Bank Credit Status', 40, 338);
  ctx.fillStyle = '#DC2626';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('No bank SMS / Soundbox alert received', 40, 360);

  // Redacted strip box
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(40, 392, 360, 34);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('REDACTED: NO PIN / NO OTP / NO BANK NUMBER', 64, 413);

  // Watermark footer
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('ILLUSTRATIVE SAMPLE RECEIPT FOR DEMO TESTING', 54, 526);

  return canvas.toDataURL('image/png');
}

export function getStaticIllustrativePreviewSvg(
  title: string,
  amount: string,
  filename: string
): string {
  const safeTitle = title.replace(/[<>&"']/g, '').slice(0, 38);
  const safeAmount = amount.replace(/[<>&"']/g, '').slice(0, 16);
  const safeFile = filename.replace(/[<>&"']/g, '').slice(0, 36);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="260" viewBox="0 0 440 260">
    <rect width="440" height="260" fill="#F8FAFC"/>
    <rect x="16" y="16" width="408" height="228" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect x="16" y="16" width="408" height="62" rx="8" fill="#0F172A"/>
    <text x="32" y="42" fill="#94A3B8" font-family="sans-serif" font-size="11" font-weight="600">ILLUSTRATIVE REDACTED EVIDENCE PREVIEW</text>
    <text x="32" y="64" fill="#FFFFFF" font-family="sans-serif" font-size="14" font-weight="700">${safeTitle}</text>
    <text x="32" y="114" fill="#64748B" font-family="sans-serif" font-size="11">Claimed Amount</text>
    <text x="32" y="138" fill="#DC2626" font-family="sans-serif" font-size="22" font-weight="700">${safeAmount}</text>
    <text x="200" y="114" fill="#64748B" font-family="sans-serif" font-size="11">Attached File</text>
    <text x="200" y="134" fill="#0F172A" font-family="monospace" font-size="12">${safeFile}</text>
    <rect x="32" y="164" width="376" height="30" rx="4" fill="#F1F5F9"/>
    <text x="44" y="183" fill="#16A34A" font-family="sans-serif" font-size="11" font-weight="700">PII &amp; Credential Redacted · No PIN / OTP Included</text>
    <text x="32" y="222" fill="#64748B" font-family="sans-serif" font-size="11">Merchant soundbox / bank SMS did not confirm credit.</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
