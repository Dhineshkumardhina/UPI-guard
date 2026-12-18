import { FraudIncident, Language } from '../types';

export type DistrictKey = 'tnagar' | 'pondyBazaar' | 'mambalam' | 'kodambakkam';

export interface DistrictMeta {
  key: DistrictKey;
  labelEn: string;
  labelTa: string;
  color: string;
  areaKeywords: string[];
}

export const DISTRICTS: DistrictMeta[] = [
  {
    key: 'tnagar',
    labelEn: 'T. Nagar',
    labelTa: 'தி. நகர்',
    color: '#2563EB',
    areaKeywords: ['t. nagar', 'ranganathan', 'panagal'],
  },
  {
    key: 'pondyBazaar',
    labelEn: 'Pondy Bazaar',
    labelTa: 'பாண்டி பஜார்',
    color: '#DC2626',
    areaKeywords: ['pondy', 'bazaar'],
  },
  {
    key: 'mambalam',
    labelEn: 'Mambalam',
    labelTa: 'மாம்பலம்',
    color: '#F59E0B',
    areaKeywords: ['mambalam'],
  },
  {
    key: 'kodambakkam',
    labelEn: 'Kodambakkam',
    labelTa: 'கோடம்பாக்கம்',
    color: '#0EA5E9',
    areaKeywords: ['kodambakkam'],
  },
];

export interface DailyDistrictTrendPoint {
  date: string;
  dayLabel: string;
  shortDate: string;
  tnagar: number;
  pondyBazaar: number;
  mambalam: number;
  kodambakkam: number;
  total: number;
}

export interface DistrictSummaryStat {
  meta: DistrictMeta;
  total7d: number;
  latestDayCount: number;
  deltaPercent: number;
}

interface BaseDayRow {
  date: string;
  labelEn: string;
  labelTa: string;
  shortEn: string;
  shortTa: string;
  counts: Record<DistrictKey, number>;
}

const BASE_7_DAY_ROWS: BaseDayRow[] = [
  {
    date: '2026-12-11',
    labelEn: 'Dec 11 (Fri)',
    labelTa: 'டிச 11 (வெள்)',
    shortEn: '11 Dec',
    shortTa: 'டிச 11',
    counts: { tnagar: 9, pondyBazaar: 6, mambalam: 4, kodambakkam: 3 },
  },
  {
    date: '2026-12-12',
    labelEn: 'Dec 12 (Sat)',
    labelTa: 'டிச 12 (சனி)',
    shortEn: '12 Dec',
    shortTa: 'டிச 12',
    counts: { tnagar: 13, pondyBazaar: 9, mambalam: 5, kodambakkam: 4 },
  },
  {
    date: '2026-12-13',
    labelEn: 'Dec 13 (Sun)',
    labelTa: 'டிச 13 (ஞாயி)',
    shortEn: '13 Dec',
    shortTa: 'டிச 13',
    counts: { tnagar: 11, pondyBazaar: 8, mambalam: 6, kodambakkam: 3 },
  },
  {
    date: '2026-12-14',
    labelEn: 'Dec 14 (Mon)',
    labelTa: 'டிச 14 (திங்)',
    shortEn: '14 Dec',
    shortTa: 'டிச 14',
    counts: { tnagar: 8, pondyBazaar: 7, mambalam: 4, kodambakkam: 2 },
  },
  {
    date: '2026-12-15',
    labelEn: 'Dec 15 (Tue)',
    labelTa: 'டிச 15 (செவ்)',
    shortEn: '15 Dec',
    shortTa: 'டிச 15',
    counts: { tnagar: 12, pondyBazaar: 10, mambalam: 5, kodambakkam: 4 },
  },
  {
    date: '2026-12-16',
    labelEn: 'Dec 16 (Wed)',
    labelTa: 'டிச 16 (புத)',
    shortEn: '16 Dec',
    shortTa: 'டிச 16',
    counts: { tnagar: 14, pondyBazaar: 11, mambalam: 7, kodambakkam: 5 },
  },
  {
    date: '2026-12-17',
    labelEn: 'Dec 17 (Today)',
    labelTa: 'டிச 17 (இன்று)',
    shortEn: '17 Dec',
    shortTa: 'டிச 17',
    counts: { tnagar: 14, pondyBazaar: 12, mambalam: 6, kodambakkam: 4 },
  },
];

export function matchIncidentDistrict(incident: FraudIncident): DistrictKey {
  const haystack = `${incident.cityArea} ${incident.zone}`.toLowerCase();
  for (const district of DISTRICTS) {
    if (district.areaKeywords.some((kw) => haystack.includes(kw))) {
      return district.key;
    }
  }
  return 'tnagar';
}

export function buildSevenDayDistrictTrends(
  incidents: FraudIncident[],
  language: Language
): {
  series: DailyDistrictTrendPoint[];
  summaries: DistrictSummaryStat[];
  total7dAll: number;
  peakDistrict: DistrictSummaryStat;
  peakDay: DailyDistrictTrendPoint;
} {
  const liveByDateDistrict: Record<string, Record<DistrictKey, number>> = {};
  for (const row of BASE_7_DAY_ROWS) {
    liveByDateDistrict[row.date] = {
      tnagar: 0,
      pondyBazaar: 0,
      mambalam: 0,
      kodambakkam: 0,
    };
  }

  for (const inc of incidents) {
    if (inc.status === 'flagged') continue;
    const district = matchIncidentDistrict(inc);
    const targetDate = liveByDateDistrict[inc.date] ? inc.date : '2026-12-17';
    liveByDateDistrict[targetDate][district] += Math.max(1, inc.reportsCount > 1 ? 1 : 1);
  }

  const series: DailyDistrictTrendPoint[] = BASE_7_DAY_ROWS.map((row) => {
    const live = liveByDateDistrict[row.date];
    const tnagar = row.counts.tnagar + live.tnagar;
    const pondyBazaar = row.counts.pondyBazaar + live.pondyBazaar;
    const mambalam = row.counts.mambalam + live.mambalam;
    const kodambakkam = row.counts.kodambakkam + live.kodambakkam;
    return {
      date: row.date,
      dayLabel: language === 'ta' ? row.labelTa : row.labelEn,
      shortDate: language === 'ta' ? row.shortTa : row.shortEn,
      tnagar,
      pondyBazaar,
      mambalam,
      kodambakkam,
      total: tnagar + pondyBazaar + mambalam + kodambakkam,
    };
  });

  const summaries: DistrictSummaryStat[] = DISTRICTS.map((meta) => {
    const total7d = series.reduce((acc, day) => acc + day[meta.key], 0);
    const firstDay = series[0][meta.key];
    const latestDayCount = series[series.length - 1][meta.key];
    const deltaPercent =
      firstDay > 0 ? Math.round(((latestDayCount - firstDay) / firstDay) * 100) : 0;

    return {
      meta,
      total7d,
      latestDayCount,
      deltaPercent,
    };
  });

  const total7dAll = summaries.reduce((acc, s) => acc + s.total7d, 0);
  const peakDistrict = [...summaries].sort((a, b) => b.total7d - a.total7d)[0];
  const peakDay = [...series].sort((a, b) => b.total - a.total)[0];

  return {
    series,
    summaries,
    total7dAll,
    peakDistrict,
    peakDay,
  };
}
