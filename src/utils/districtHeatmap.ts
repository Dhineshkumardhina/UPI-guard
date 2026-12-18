import { FraudIncident, Language } from '../types';

export type ThreatRiskTier = 'critical' | 'elevated' | 'moderate';

export interface DistrictClusterHotspot {
  id: string;
  districtEn: string;
  districtTa: string;
  zoneEn: string;
  zoneTa: string;
  mapX: number;
  mapY: number;
  mobileX: number;
  mobileY: number;
  baseDensity: number;
  heatIntensity: number; // 0-100
  riskTier: ThreatRiskTier;
  incidentCount: number;
  corroborationsTotal: number;
  verifiedCount: number;
  peakWindow: string;
  dominantTechnique: string;
  distanceKm: number;
  incidents: FraudIncident[];
}

interface DistrictAnchor {
  id: string;
  districtEn: string;
  districtTa: string;
  zoneEn: string;
  zoneTa: string;
  keywords: string[];
  mapX: number;
  mapY: number;
  mobileX: number;
  mobileY: number;
  baseDensity: number;
  baseCorroborations: number;
  peakWindow: string;
  fallbackTechnique: string;
  distanceKm: number;
}

const DISTRICT_ANCHORS: DistrictAnchor[] = [
  {
    id: 'ranganathan',
    districtEn: 'Ranganathan St · T. Nagar',
    districtTa: 'ரங்கநாதன் தெரு · தி. நகர்',
    zoneEn: 'Ranganathan St Zone',
    zoneTa: 'ரங்கநாதன் தெரு மண்டலம்',
    keywords: ['ranganathan'],
    mapX: 365,
    mapY: 165,
    mobileX: 215,
    mobileY: 95,
    baseDensity: 48,
    baseCorroborations: 11,
    peakWindow: '17:30 – 21:00',
    fallbackTechnique: 'Edited UPI Success Screen',
    distanceKm: 0.45,
  },
  {
    id: 'tnagar_market',
    districtEn: 'T. Nagar Market Core',
    districtTa: 'தி. நகர் மார்க்கெட் மையம்',
    zoneEn: 'T. Nagar Market Zone',
    zoneTa: 'தி. நகர் மார்க்கெட் மண்டலம்',
    keywords: ['t. nagar market', 'usman'],
    mapX: 300,
    mapY: 185,
    mobileX: 175,
    mobileY: 110,
    baseDensity: 40,
    baseCorroborations: 9,
    peakWindow: '16:30 – 20:30',
    fallbackTechnique: 'Edited UPI Success Screen',
    distanceKm: 0.25,
  },
  {
    id: 'pondy_bazaar',
    districtEn: 'Pondy Bazaar Corridor',
    districtTa: 'பாண்டி பஜார் மண்டலம்',
    zoneEn: 'Pondy Bazaar Zone',
    zoneTa: 'பாண்டி பஜார் பகுதி',
    keywords: ['pondy', 'bazaar'],
    mapX: 210,
    mapY: 240,
    mobileX: 120,
    mobileY: 140,
    baseDensity: 36,
    baseCorroborations: 8,
    peakWindow: '18:00 – 21:30',
    fallbackTechnique: 'Rushed Counter Exit',
    distanceKm: 0.9,
  },
  {
    id: 'panagal_park',
    districtEn: 'Panagal Park Ring',
    districtTa: 'பனகல் பார்க் வட்டம்',
    zoneEn: 'Panagal Park Zone',
    zoneTa: 'பனகல் பார்க் மண்டலம்',
    keywords: ['panagal'],
    mapX: 255,
    mapY: 115,
    mobileX: 142,
    mobileY: 64,
    baseDensity: 28,
    baseCorroborations: 6,
    peakWindow: '15:30 – 19:30',
    fallbackTechnique: 'Fake Soundbox / Audio Spoof',
    distanceKm: 1.1,
  },
  {
    id: 'mambalam',
    districtEn: 'Mambalam Station Belt',
    districtTa: 'மாம்பலம் நிலையப் பகுதி',
    zoneEn: 'Mambalam Station Zone',
    zoneTa: 'மாம்பலம் நிலைய மண்டலம்',
    keywords: ['mambalam'],
    mapX: 460,
    mapY: 250,
    mobileX: 268,
    mobileY: 148,
    baseDensity: 22,
    baseCorroborations: 4,
    peakWindow: '17:00 – 20:00',
    fallbackTechnique: 'Pending Transaction Claim',
    distanceKm: 1.4,
  },
  {
    id: 'kodambakkam',
    districtEn: 'Kodambakkam Bridge',
    districtTa: 'கோடம்பாக்கம் பாலம்',
    zoneEn: 'Kodambakkam Bridge Zone',
    zoneTa: 'கோடம்பாக்கம் பால மண்டலம்',
    keywords: ['kodambakkam'],
    mapX: 135,
    mapY: 135,
    mobileX: 74,
    mobileY: 76,
    baseDensity: 18,
    baseCorroborations: 3,
    peakWindow: '18:30 – 21:00',
    fallbackTechnique: 'Pending Transaction Claim',
    distanceKm: 3.4,
  },
];

export function matchAnchorId(incident: FraudIncident): string {
  const text = `${incident.zone} ${incident.cityArea}`.toLowerCase();
  for (const anchor of DISTRICT_ANCHORS) {
    if (anchor.keywords.some((kw) => text.includes(kw))) {
      return anchor.id;
    }
  }
  return 'tnagar_market';
}

export function buildDistrictRiskClusters(
  incidents: FraudIncident[],
  radiusKm: number
): DistrictClusterHotspot[] {
  const active = incidents.filter((inc) => inc.status !== 'flagged');

  return DISTRICT_ANCHORS.filter((a) => a.distanceKm <= Math.max(radiusKm, 1.5) || active.some((inc) => matchAnchorId(inc) === a.id && inc.distanceKm <= radiusKm))
    .map((anchor) => {
      const matched = active.filter((inc) => matchAnchorId(inc) === anchor.id);
      const verifiedCount = matched.filter(
        (i) => i.status === 'verified' || i.status === 'elevated_risk'
      ).length;
      const liveCorroborations = matched.reduce((acc, i) => acc + i.reportsCount, 0);
      const liveBoost =
        matched.length * 14 + verifiedCount * 10 + liveCorroborations * 3;
      const heatIntensity = Math.min(98, Math.max(20, anchor.baseDensity + liveBoost));

      const riskTier: ThreatRiskTier =
        heatIntensity >= 74
          ? 'critical'
          : heatIntensity >= 50
            ? 'elevated'
            : 'moderate';

      const techniqueCounts: Record<string, number> = {};
      for (const inc of matched) {
        techniqueCounts[inc.scamTechnique] =
          (techniqueCounts[inc.scamTechnique] || 0) + 1;
      }
      const dominantTechnique =
        Object.entries(techniqueCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ??
        anchor.fallbackTechnique;

      return {
        id: anchor.id,
        districtEn: anchor.districtEn,
        districtTa: anchor.districtTa,
        zoneEn: anchor.zoneEn,
        zoneTa: anchor.zoneTa,
        mapX: anchor.mapX,
        mapY: anchor.mapY,
        mobileX: anchor.mobileX,
        mobileY: anchor.mobileY,
        baseDensity: anchor.baseDensity,
        heatIntensity,
        riskTier,
        incidentCount: matched.length,
        corroborationsTotal: anchor.baseCorroborations + liveCorroborations,
        verifiedCount,
        peakWindow: anchor.peakWindow,
        dominantTechnique,
        distanceKm: anchor.distanceKm,
        incidents: matched,
      };
    })
    .sort((a, b) => b.heatIntensity - a.heatIntensity);
}

export function getRiskTierLabel(tier: ThreatRiskTier, language: Language): string {
  if (tier === 'critical') {
    return language === 'ta' ? 'அதிக அடர்த்தி அபாயம்' : 'High-Density Threat';
  }
  if (tier === 'elevated') {
    return language === 'ta' ? 'உயர்ந்த மண்டல அபாயம்' : 'Elevated Cluster';
  }
  return language === 'ta' ? 'மிதமான கண்காணிப்பு' : 'Moderate Watch';
}
