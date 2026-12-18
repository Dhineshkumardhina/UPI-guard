import { EvidenceAiAnalysis, Language } from '../types';

export type PreCheckVerdict = 'safe_to_handover' | 'hold_and_verify' | 'high_risk_hold';

export interface UtrCheckRecord {
  id: string;
  utr: string;
  amount: string;
  pspApp: 'gpay' | 'phonepe' | 'paytm' | 'bhim';
  verdict: PreCheckVerdict;
  checkedAt: string;
  checkedAtMs?: number;
}

export interface ScreenshotSanitySignal {
  width: number;
  height: number;
  aspectRatio: number;
  isPortraitPhoneRatio: boolean;
  suspiciousCrop: boolean;
  flatHeaderBanner: boolean;
  lowResolution: boolean;
  reasonsEn: string[];
  reasonsTa: string[];
}

export interface UtrPreCheckResult {
  normalizedUtr: string;
  verdict: PreCheckVerdict;
  score: number;
  reasonsEn: string[];
  reasonsTa: string[];
  isDuplicate: boolean;
}

const KNOWN_SCAM_REPLAY_UTRS = new Set([
  '435218904312',
  '435299881122',
  '635011223344',
]);

export const UTR_HISTORY_STORAGE_KEY = 'upi_guard_utr_history_v1';

export function loadUtrHistory(): UtrCheckRecord[] {
  try {
    const raw = localStorage.getItem(UTR_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as UtrCheckRecord[];
  } catch {
    return [];
  }
}

export function saveUtrHistory(records: UtrCheckRecord[]): void {
  try {
    localStorage.setItem(UTR_HISTORY_STORAGE_KEY, JSON.stringify(records.slice(0, 8)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function inspectScreenshotSanity(
  imageDataUrl: string
): Promise<ScreenshotSanitySignal> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not inspect screenshot'));
    el.src = imageDataUrl;
  });

  const width = img.naturalWidth || img.width || 440;
  const height = img.naturalHeight || img.height || 560;
  const aspectRatio = Number((width / Math.max(1, height)).toFixed(2));
  const isPortraitPhoneRatio = aspectRatio >= 0.38 && aspectRatio <= 0.68;
  const suspiciousCrop = aspectRatio > 0.85 || height < 420;
  const lowResolution = width < 320 || height < 380;

  let flatHeaderBanner = false;
  try {
    const canvas = document.createElement('canvas');
    const sampleW = 64;
    const sampleH = 64;
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, sampleW, sampleH);
      const data = ctx.getImageData(0, 0, sampleW, 12).data;
      let greenOrAmberPixels = 0;
      const total = sampleW * 12;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const isSyntheticGreen = g > 135 && r < 60 && b < 110;
        const isSyntheticAmber = r > 210 && g > 125 && b < 45;
        if (isSyntheticGreen || isSyntheticAmber) {
          greenOrAmberPixels += 1;
        }
      }
      if (greenOrAmberPixels / total > 0.52) {
        flatHeaderBanner = true;
      }
    }
  } catch {
    flatHeaderBanner = false;
  }

  const reasonsEn: string[] = [];
  const reasonsTa: string[] = [];

  if (isPortraitPhoneRatio && !suspiciousCrop) {
    reasonsEn.push(`Full mobile screen aspect (${width}x${height}) looks consistent.`);
    reasonsTa.push(`முழு மொபைல் திரை விகிதம் (${width}x${height}) இயல்பாக உள்ளது.`);
  } else if (suspiciousCrop) {
    reasonsEn.push(
      `Cropped or non-phone aspect (${width}x${height}) — status bar or timestamp may be cut off.`
    );
    reasonsTa.push(
      `திரை வெட்டப்பட்ட அளவு (${width}x${height}) — நேரம் அல்லது நிலைப் பட்டை மறைக்கப்பட்டிருக்கலாம்.`
    );
  }

  if (flatHeaderBanner) {
    reasonsEn.push(
      'Large synthetic solid-color header block detected — verify directly in your merchant bank app.'
    );
    reasonsTa.push(
      'செயற்கையான ஒரே வண்ண மேல் பட்டை கண்டறியப்பட்டது — வங்கி செயலியில் நேரடியாக சரிபார்க்கவும்.'
    );
  }

  if (lowResolution) {
    reasonsEn.push('Low-resolution screenshot may indicate repeated forwarding or editing.');
    reasonsTa.push('குறைந்த தெளிவுத்திறன் — படம் பலமுறை பகிரப்பட்டதாகவோ திருத்தப்பட்டதாகவோ இருக்கலாம்.');
  }

  if (reasonsEn.length === 0) {
    reasonsEn.push(`Image dimensions (${width}x${height}) scanned cleanly.`);
    reasonsTa.push(`பட அளவு (${width}x${height}) சரிபார்க்கப்பட்டது.`);
  }

  return {
    width,
    height,
    aspectRatio,
    isPortraitPhoneRatio,
    suspiciousCrop,
    flatHeaderBanner,
    lowResolution,
    reasonsEn,
    reasonsTa,
  };
}

export function evaluateCounterPreCheck(params: {
  utr: string;
  amount: string;
  pspApp: 'gpay' | 'phonepe' | 'paytm' | 'bhim';
  soundboxHeard: boolean;
  payeeNameMatched: boolean;
  history: UtrCheckRecord[];
  activeSessionUtr?: string;
  reportedDescriptions?: string[];
  screenshotSanity?: ScreenshotSanitySignal | null;
  aiAnalysis?: EvidenceAiAnalysis;
}): UtrPreCheckResult {
  const normalizedUtr = params.utr.trim().toUpperCase().replace(/\s+/g, '');
  const reasonsEn: string[] = [];
  const reasonsTa: string[] = [];
  let score = 100;
  let isDuplicate = false;
  let hardBlock = false;

  // 1. Format check
  const isTwelveDigit = /^\d{12}$/.test(normalizedUtr);
  const isAppOrderId = /^(T\d{12,}|CIC[A-Z0-9]{8,}|PTM\d{8,})$/i.test(normalizedUtr);

  if (!normalizedUtr) {
    score -= 35;
    reasonsEn.push('No 12-digit UPI UTR entered. Rely strictly on Soundbox or bank credit SMS.');
    reasonsTa.push('12-இலக்க UPI UTR உள்ளிடப்படவில்லை. Soundbox அல்லது வங்கி SMS-ஐ மட்டுமே நம்பவும்.');
  } else if (isTwelveDigit) {
    if (
      /^(\d)\1{6,}$/.test(normalizedUtr) ||
      normalizedUtr === '123456789012' ||
      normalizedUtr === '012345678901'
    ) {
      score -= 65;
      hardBlock = true;
      reasonsEn.push('Sequential or repeating digits detected — likely a placeholder or edited UTR.');
      reasonsTa.push('ஒரே எண் அல்லது வரிசை எண்கள் — இது திருத்தப்பட்ட போலி UTR ஆக இருக்கலாம்.');
    } else {
      reasonsEn.push('Valid 12-digit NPCI UTR numeric structure detected.');
      reasonsTa.push('சரியான 12-இலக்க NPCI UTR எண் அமைப்பு கண்டறியப்பட்டது.');
    }
  } else if (isAppOrderId) {
    score -= 30;
    reasonsEn.push(
      'App Transaction ID detected instead of 12-digit Bank UTR. Ask buyer to expand details and show the 12-digit UPI Ref No.'
    );
    reasonsTa.push(
      '12-இலக்க வங்கி UTR-க்குப் பதிலாக App Transaction ID காட்டப்பட்டுள்ளது. 12-இலக்க UPI Ref எண் காட்டக் கேட்கவும்.'
    );
  } else {
    score -= 55;
    hardBlock = true;
    reasonsEn.push(
      `Invalid UTR length/format ("${normalizedUtr}"). Genuine UPI Bank UTRs contain exactly 12 digits.`
    );
    reasonsTa.push(
      `தவறான UTR அமைப்பு ("${normalizedUtr}"). உண்மையான UPI வங்கி UTR எண் சரியாக 12 இலக்கங்களைக் கொண்டிருக்கும்.`
    );
  }

  // 2. Duplicate / replay check (against known scam clusters, community reports, and prior counter checks)
  const matchedCommunityReport =
    normalizedUtr &&
    normalizedUtr.length >= 8 &&
    params.reportedDescriptions?.some((desc) => desc.toUpperCase().includes(normalizedUtr));

  const priorCounterDuplicate =
    normalizedUtr &&
    params.activeSessionUtr !== normalizedUtr &&
    params.history.some((item) => item.utr === normalizedUtr);

  if (normalizedUtr && (KNOWN_SCAM_REPLAY_UTRS.has(normalizedUtr) || matchedCommunityReport)) {
    score -= 75;
    isDuplicate = true;
    hardBlock = true;
    reasonsEn.push(
      'HIGH RISK REPLAY: This UTR matches a previously reported neighbourhood fake-receipt cluster!'
    );
    reasonsTa.push(
      'உயர் அபாயம்: இந்த UTR எண் முன்பு அருகிலுள்ள கடைகளில் புகார் செய்யப்பட்ட போலி ரசீதுடன் பொருந்துகிறது!'
    );
  } else if (priorCounterDuplicate) {
    score -= 70;
    isDuplicate = true;
    hardBlock = true;
    reasonsEn.push(
      'DUPLICATE UTR ALERT: This exact UTR was already checked at your counter earlier — possible screenshot reuse!'
    );
    reasonsTa.push(
      'நகல் UTR எச்சரிக்கை: இதே UTR எண் ஏற்கனவே உங்கள் கவுண்டரில் சோதிக்கப்பட்டுள்ளது — பழைய ஸ்கிரீன்ஷாட் மீண்டும் காட்டப்படலாம்!'
    );
  }

  // 3. Counter confirmations
  if (params.soundboxHeard) {
    reasonsEn.push('Confirmed: Soundbox or official merchant bank SMS announced the amount.');
    reasonsTa.push('உறுதி செய்யப்பட்டது: Soundbox அல்லது வங்கி SMS தொகையை அறிவித்தது.');
  } else {
    score -= 35;
    reasonsEn.push('Pending: No Soundbox chime or bank credit SMS confirmed yet.');
    reasonsTa.push('நிலுவையில்: Soundbox ஒலி அல்லது வங்கி வரவு SMS இன்னும் உறுதிசெய்யப்படவில்லை.');
  }

  if (params.payeeNameMatched) {
    reasonsEn.push('Confirmed: Payee name on payment screen matches your registered shop.');
    reasonsTa.push('உறுதி செய்யப்பட்டது: பணம் பெறுநர் பெயர் உங்கள் கடையுடன் பொருந்துகிறது.');
  } else {
    score -= 25;
    reasonsEn.push('Caution: Payee shop name not yet confirmed on customer screen.');
    reasonsTa.push('கவனம்: வாடிக்கையாளர் திரையில் உங்கள் கடைப் பெயர் இன்னும் உறுதிப்படுத்தப்படவில்லை.');
  }

  // 4. Instant client-side screenshot sanity inspection
  if (params.screenshotSanity) {
    if (params.screenshotSanity.flatHeaderBanner) {
      score -= 30;
      reasonsEn.push(
        'Screenshot check: Synthetic solid-color top banner detected without normal OS chrome.'
      );
      reasonsTa.push(
        'ஸ்கிரீன்ஷாட் சோதனை: இயல்பற்ற ஒரே வண்ண மேல் பட்டை கண்டறியப்பட்டது.'
      );
    }
    if (params.screenshotSanity.suspiciousCrop) {
      score -= 20;
      reasonsEn.push(
        `Screenshot check: Cropped/irregular dimensions (${params.screenshotSanity.width}x${params.screenshotSanity.height}) may hide status bar or timestamp.`
      );
      reasonsTa.push(
        `ஸ்கிரீன்ஷாட் சோதனை: வெட்டப்பட்ட அளவு (${params.screenshotSanity.width}x${params.screenshotSanity.height}) நேரத்தை மறைக்கலாம்.`
      );
    }
    if (
      !params.screenshotSanity.flatHeaderBanner &&
      !params.screenshotSanity.suspiciousCrop &&
      !params.screenshotSanity.lowResolution
    ) {
      reasonsEn.push(
        `Screenshot check: Full mobile receipt framing (${params.screenshotSanity.width}x${params.screenshotSanity.height}).`
      );
      reasonsTa.push(
        `ஸ்கிரீன்ஷாட் சோதனை: முழு மொபைல் ரசீது அளவு (${params.screenshotSanity.width}x${params.screenshotSanity.height}) சரியாக உள்ளது.`
      );
    }
  }

  // 5. Optional AI screenshot inspection cues
  if (params.aiAnalysis) {
    if (
      params.aiAnalysis.confidenceLevel === 'High' ||
      params.aiAnalysis.tamperingCues.length >= 2
    ) {
      score -= 45;
      hardBlock = true;
      reasonsEn.push(
        `AI receipt inspection flagged tampering signal (${params.aiAnalysis.suggestedTechnique}).`
      );
      reasonsTa.push(
        `AI ஸ்கிரீன்ஷாட் ஆய்வில் மாற்றம் செய்யப்பட்ட அறிகுறி கண்டறியப்பட்டது (${params.aiAnalysis.suggestedTechnique}).`
      );
    } else {
      reasonsEn.push('AI receipt check found no high-confidence tampering anomalies.');
      reasonsTa.push('AI ஸ்கிரீன்ஷாட் ஆய்வில் பெரிய மாற்ற அறிகுறிகள் இல்லை.');
    }
  }

  const clampedScore = Math.max(5, Math.min(100, score));
  let verdict: PreCheckVerdict = 'safe_to_handover';
  if (hardBlock || clampedScore < 50) {
    verdict = 'high_risk_hold';
  } else if (!params.soundboxHeard || clampedScore < 85) {
    verdict = 'hold_and_verify';
  }

  return {
    normalizedUtr,
    verdict,
    score: clampedScore,
    reasonsEn,
    reasonsTa,
    isDuplicate,
  };
}

export function getVerdictLabel(verdict: PreCheckVerdict, language: Language): string {
  if (verdict === 'safe_to_handover') {
    return language === 'ta' ? 'பொருள் வழங்க பாதுகாப்பானது' : 'Safe to Hand Over';
  }
  if (verdict === 'hold_and_verify') {
    return language === 'ta'
      ? 'நிறுத்தி வங்கிச் செயலியை சரிபார்க்கவும்'
      : 'Hold & Verify Bank App';
  }
  return language === 'ta'
    ? 'உயர் அபாயம் — பொருளை வழங்காதீர்கள்'
    : 'High Risk — Do Not Release Goods';
}
