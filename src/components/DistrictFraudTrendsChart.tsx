import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import { FraudIncident, Language } from '../types';
import { getText } from '../i18n';
import {
  buildSevenDayDistrictTrends,
  DISTRICTS,
  DistrictKey,
} from '../utils/districtTrends';

interface DistrictFraudTrendsChartProps {
  incidents: FraudIncident[];
  language: Language;
  onOpenMap?: () => void;
}

type ChartMode = 'trend' | 'stacked';

interface CustomTooltipPayloadItem {
  dataKey?: string;
  value?: number;
  color?: string;
  name?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
  language: Language;
  totalText: string;
  reportsUnit: string;
}

function DistrictTrendTooltip({
  active,
  payload,
  label,
  totalText,
  reportsUnit,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const sorted = [...payload].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const total = sorted.reduce((sum, item) => sum + (item.value ?? 0), 0);

  return (
    <div className="bg-surface-card border border-outline-variant rounded-md px-3.5 py-2.5 shadow-md text-xs min-w-[210px]">
      <p className="font-semibold text-on-surface pb-1.5 mb-1.5 border-b border-outline-variant">
        {label}
      </p>
      <div className="flex flex-col gap-1">
        {sorted.map((entry) => (
          <div
            key={String(entry.dataKey)}
            className="flex items-center justify-between gap-4"
          >
            <span className="inline-flex items-center gap-1.5 text-text-secondary">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-semibold text-on-surface tabular-nums">
              {entry.value ?? 0} {reportsUnit}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 pt-1.5 border-t border-outline-variant flex items-center justify-between gap-4">
        <span className="text-text-secondary">{totalText}</span>
        <span className="font-mono font-bold text-primary tabular-nums">
          {total}
        </span>
      </div>
    </div>
  );
}

export function DistrictFraudTrendsChart({
  incidents,
  language,
  onOpenMap,
}: DistrictFraudTrendsChartProps) {
  const t = getText(language);
  const [chartMode, setChartMode] = useState<ChartMode>('trend');
  const [activeDistricts, setActiveDistricts] = useState<DistrictKey[]>([
    'tnagar',
    'pondyBazaar',
    'mambalam',
    'kodambakkam',
  ]);

  const { series, summaries, total7dAll, peakDistrict, peakDay } = useMemo(
    () => buildSevenDayDistrictTrends(incidents, language),
    [incidents, language]
  );

  const toggleDistrict = (key: DistrictKey) => {
    setActiveDistricts((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const selectAllDistricts = () => {
    setActiveDistricts(DISTRICTS.map((d) => d.key));
  };

  const isAllSelected = activeDistricts.length === DISTRICTS.length;
  const visibleDistricts = DISTRICTS.filter((d) =>
    activeDistricts.includes(d.key)
  );

  return (
    <section
      aria-label={t.districtTrends.title}
      className="bg-surface-card border border-outline-variant rounded-md p-5 sm:p-6 shadow-sm flex flex-col gap-4"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-title text-lg font-semibold text-on-surface">
            {t.districtTrends.title}
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary">
            {t.districtTrends.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Segmented Chart View Switcher */}
          <div
            role="group"
            aria-label="Chart display mode"
            className="inline-flex items-center gap-1 p-1 bg-surface-secondary rounded-md border border-outline-variant"
          >
            <button
              type="button"
              onClick={() => setChartMode('trend')}
              aria-pressed={chartMode === 'trend'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'trend'
                  ? 'bg-surface-card text-on-surface shadow-sm'
                  : 'text-text-secondary hover:text-on-surface'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.districtTrends.modeTrend}</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('stacked')}
              aria-pressed={chartMode === 'stacked'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'stacked'
                  ? 'bg-surface-card text-on-surface shadow-sm'
                  : 'text-text-secondary hover:text-on-surface'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.districtTrends.modeStacked}</span>
            </button>
          </div>

          {onOpenMap && (
            <button
              type="button"
              onClick={onOpenMap}
              className="text-xs font-semibold text-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer px-1"
            >
              {t.districtTrends.openMapLink} &rarr;
            </button>
          )}
        </div>
      </div>

      {/* Quantitative Summary Strip (clean hairline divider, tabular numerals) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-3 border-y border-outline-variant">
        <div className="flex items-baseline justify-between sm:block">
          <p className="text-xs text-text-secondary">
            {t.districtTrends.total7dLabel}
          </p>
          <p className="font-headline text-xl font-bold text-on-surface tabular-nums mt-0.5">
            {total7dAll}{' '}
            <span className="text-xs font-normal text-text-secondary">
              {t.districtTrends.reportsUnit}
            </span>
          </p>
        </div>

        <div className="flex items-baseline justify-between sm:block">
          <p className="text-xs text-text-secondary">
            {t.districtTrends.peakDistrictLabel}
          </p>
          <p className="font-title text-sm sm:text-base font-semibold text-on-surface mt-0.5">
            {language === 'ta'
              ? peakDistrict.meta.labelTa
              : peakDistrict.meta.labelEn}{' '}
            <span className="font-mono text-xs text-high-risk tabular-nums">
              ({peakDistrict.total7d})
            </span>
          </p>
        </div>

        <div className="flex items-baseline justify-between sm:block">
          <p className="text-xs text-text-secondary">
            {t.districtTrends.peakDayLabel}
          </p>
          <p className="font-title text-sm sm:text-base font-semibold text-on-surface mt-0.5">
            {peakDay.dayLabel}{' '}
            <span className="font-mono text-xs text-primary tabular-nums">
              ({peakDay.total} {t.districtTrends.reportsUnit})
            </span>
          </p>
        </div>
      </div>

      {/* District Filter Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={selectAllDistricts}
          aria-pressed={isAllSelected}
          className={`px-3 py-1.5 rounded text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isAllSelected
              ? 'bg-deep-navy text-on-deep-navy border-deep-navy'
              : 'bg-surface-secondary text-text-secondary border-outline-variant hover:text-on-surface'
          }`}
        >
          {t.districtTrends.allDistricts}
        </button>

        {summaries.map(({ meta, total7d, deltaPercent }) => {
          const isActive = activeDistricts.includes(meta.key);
          const label = language === 'ta' ? meta.labelTa : meta.labelEn;
          const deltaLabel =
            deltaPercent >= 0 ? `+${deltaPercent}%` : `${deltaPercent}%`;

          return (
            <button
              key={meta.key}
              type="button"
              onClick={() => toggleDistrict(meta.key)}
              aria-pressed={isActive}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-surface-card text-on-surface border-outline shadow-sm'
                  : 'bg-surface-secondary/60 text-text-muted border-outline-variant opacity-70 hover:opacity-100'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: meta.color }}
              />
              <span>{label}</span>
              <span className="font-mono tabular-nums text-text-secondary">
                {total7d}
              </span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  deltaPercent > 0 ? 'text-high-risk' : 'text-safe'
                }`}
              >
                {deltaLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Recharts Canvas */}
      {visibleDistricts.length === 0 ? (
        <div className="h-64 rounded-md border border-dashed border-outline-variant bg-surface-secondary/40 flex flex-col items-center justify-center gap-3 px-4 text-center">
          <p className="text-sm text-text-secondary max-w-md">
            {t.districtTrends.emptyPrompt}
          </p>
          <button
            type="button"
            onClick={selectAllDistricts}
            className="px-4 py-2 rounded bg-primary text-on-primary text-xs font-semibold hover:opacity-95 cursor-pointer"
          >
            {t.districtTrends.showAllBtn}
          </button>
        </div>
      ) : (
        <div className="w-full h-64 sm:h-72">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {chartMode === 'trend' ? (
              <AreaChart
                data={series}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  {visibleDistricts.map((district) => (
                    <linearGradient
                      key={district.key}
                      id={`grad-${district.key}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor={district.color}
                        stopOpacity={0.18}
                      />
                      <stop
                        offset="95%"
                        stopColor={district.color}
                        stopOpacity={0.01}
                      />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={
                    <DistrictTrendTooltip
                      language={language}
                      totalText={t.districtTrends.tooltipTotal}
                      reportsUnit={t.districtTrends.reportsUnit}
                    />
                  }
                />
                {visibleDistricts.map((district) => (
                  <Area
                    key={district.key}
                    type="monotone"
                    dataKey={district.key}
                    name={
                      language === 'ta' ? district.labelTa : district.labelEn
                    }
                    stroke={district.color}
                    strokeWidth={2.25}
                    fill={`url(#grad-${district.key})`}
                    activeDot={{ r: 5, strokeWidth: 0 }}
                  />
                ))}
              </AreaChart>
            ) : (
              <BarChart
                data={series}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={
                    <DistrictTrendTooltip
                      language={language}
                      totalText={t.districtTrends.tooltipTotal}
                      reportsUnit={t.districtTrends.reportsUnit}
                    />
                  }
                />
                {visibleDistricts.map((district, index) => (
                  <Bar
                    key={district.key}
                    dataKey={district.key}
                    name={
                      language === 'ta' ? district.labelTa : district.labelEn
                    }
                    stackId="districts"
                    fill={district.color}
                    radius={
                      index === visibleDistricts.length - 1
                        ? [4, 4, 0, 0]
                        : [0, 0, 0, 0]
                    }
                    maxBarSize={42}
                  />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
