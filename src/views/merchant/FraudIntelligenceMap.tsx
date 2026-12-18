import React, { useMemo, useRef, useState } from 'react';
import { Flame, Layers, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getRiskTierLabel,
  buildDistrictRiskClusters,
  DistrictClusterHotspot,
} from '../../utils/districtHeatmap';
import {
  getTechniqueLabel,
  getText,
  INCIDENT_TYPE_LABELS,
  STATUS_LABELS,
} from '../../i18n';
import { IncidentType } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';

export function FraudIntelligenceMap() {
  const { language, incidents, setSelectedIncidentId } = useApp();
  const t = getText(language);

  const [viewMode, setViewMode] = useState<'map' | 'heatmap' | 'list'>('heatmap');
  const [showHeatOverlay, setShowHeatOverlay] = useState<boolean>(true);
  const [radiusKm, setRadiusKm] = useState<number>(2);
  const [dateRangeHours, setDateRangeHours] = useState<number>(168);
  const [categoryFilter, setCategoryFilter] = useState<'all' | IncidentType>('all');
  const [activeClusterId, setActiveClusterId] = useState<string | null>(null);
  const [activeDistrictId, setActiveDistrictId] = useState<string | null>('ranganathan');

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
    moved: false,
  });

  const filteredIncidents = useMemo(
    () =>
      incidents.filter((inc) => {
        if (inc.status === 'flagged') return false;
        if (inc.distanceKm > radiusKm) return false;
        if (inc.ageHours > dateRangeHours) return false;
        if (categoryFilter !== 'all' && inc.type !== categoryFilter) return false;
        return true;
      }),
    [incidents, radiusKm, dateRangeHours, categoryFilter]
  );

  const districtClusters = useMemo(
    () => buildDistrictRiskClusters(filteredIncidents, radiusKm),
    [filteredIncidents, radiusKm]
  );

  const activeCluster =
    filteredIncidents.find((i) => i.id === activeClusterId) ?? null;

  const activeDistrict: DistrictClusterHotspot | null =
    districtClusters.find((d) => d.id === activeDistrictId) ??
    districtClusters[0] ??
    null;

  const ringRadius = radiusKm === 1 ? 95 : radiusKm === 2 ? 145 : 178;

  const colorForStatus = (status: string) => {
    if (status === 'verified') return { fill: '#FFEDEA', stroke: '#DC2626', dot: '#DC2626' };
    if (status === 'under_review') return { fill: '#FFEEDE', stroke: '#F59E0B', dot: '#F59E0B' };
    return { fill: '#E5F2FF', stroke: '#0EA5E9', dot: '#0EA5E9' };
  };

  const clampPan = (x: number, y: number, currentZoom: number) => {
    const maxOffsetX = 180 * currentZoom;
    const maxOffsetY = 120 * currentZoom;
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, x)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, y)),
    };
  };

  const handleZoomIn = () => {
    setZoom((z) => {
      const next = Math.min(2.5, Number((z + 0.3).toFixed(2)));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const handleZoomOut = () => {
    setZoom((z) => {
      const next = Math.max(0.8, Number((z - 0.3).toFixed(2)));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const vw = 640 / zoom;
  const vh = 380 / zoom;
  const vx = 320 - vw / 2 - pan.x / zoom;
  const vy = 190 - vh / 2 - pan.y / zoom;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setPan(
      clampPan(
        dragRef.current.origPanX + dx,
        dragRef.current.origPanY + dy,
        zoom
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const tierTone = (tier: DistrictClusterHotspot['riskTier']) => {
    if (tier === 'critical') {
      return {
        text: 'text-high-risk',
        bar: 'bg-high-risk',
        badge: 'bg-high-risk-container text-on-high-risk-container',
        coreColor: '#DC2626',
        gradientId: 'heat-critical',
      };
    }
    if (tier === 'elevated') {
      return {
        text: 'text-on-warning-container',
        bar: 'bg-warning',
        badge: 'bg-warning-container text-on-warning-container',
        coreColor: '#F59E0B',
        gradientId: 'heat-elevated',
      };
    }
    return {
      text: 'text-on-info-container',
      bar: 'bg-info',
      badge: 'bg-info-container text-on-info-container',
      coreColor: '#0EA5E9',
      gradientId: 'heat-moderate',
    };
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-5 max-w-7xl w-full mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
            {t.map.title}
          </h1>
          <p className="text-sm text-text-secondary mt-1">{t.map.subtitle}</p>
        </div>

        <div className="inline-flex flex-wrap items-center rounded border border-outline-variant bg-surface-card p-1 gap-1">
          <button
            type="button"
            onClick={() => setViewMode('heatmap')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'heatmap'
                ? 'bg-primary text-on-primary'
                : 'text-text-secondary hover:text-on-surface'
            }`}
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.map.heatmapView}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'map'
                ? 'bg-primary text-on-primary'
                : 'text-text-secondary hover:text-on-surface'
            }`}
          >
            {t.map.mapView}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'list'
                ? 'bg-primary text-on-primary'
                : 'text-text-secondary hover:text-on-surface'
            }`}
          >
            {t.map.listView}
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <section
        aria-label="Map filters"
        className="bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-wrap items-center gap-4"
      >
        <label className="flex items-center gap-2">
          <span className="text-xs font-semibold text-text-secondary">
            {t.map.radiusLabel}
          </span>
          <select
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            className="min-h-10 rounded border border-outline bg-surface-card text-sm text-on-surface px-3 py-1.5"
          >
            <option value={1}>1 {language === 'ta' ? 'கி.மீ' : 'km'}</option>
            <option value={2}>2 {language === 'ta' ? 'கி.மீ' : 'km'}</option>
            <option value={5}>5 {language === 'ta' ? 'கி.மீ' : 'km'}</option>
          </select>
        </label>

        <label className="flex items-center gap-2">
          <span className="text-xs font-semibold text-text-secondary">
            {t.map.dateLabel}
          </span>
          <select
            value={dateRangeHours}
            onChange={(e) => setDateRangeHours(Number(e.target.value))}
            className="min-h-10 rounded border border-outline bg-surface-card text-sm text-on-surface px-3 py-1.5"
          >
            <option value={24}>
              {language === 'ta' ? 'கடந்த 24 மணி நேரம்' : 'Last 24 Hours'}
            </option>
            <option value={168}>
              {language === 'ta' ? 'கடந்த 7 நாட்கள்' : 'Last 7 Days'}
            </option>
            <option value={720}>
              {language === 'ta' ? 'கடந்த 30 நாட்கள்' : 'Last 30 Days'}
            </option>
          </select>
        </label>

        <label className="flex items-center gap-2">
          <span className="text-xs font-semibold text-text-secondary">
            {t.map.categoryLabel}
          </span>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | IncidentType)}
            className="min-h-10 rounded border border-outline bg-surface-card text-sm text-on-surface px-3 py-1.5"
          >
            <option value="all">{t.map.allTypes}</option>
            <option value="fake_screenshot">
              {INCIDENT_TYPE_LABELS.fake_screenshot[language]}
            </option>
            <option value="not_received">
              {INCIDENT_TYPE_LABELS.not_received[language]}
            </option>
            <option value="suspicious_behaviour">
              {INCIDENT_TYPE_LABELS.suspicious_behaviour[language]}
            </option>
            <option value="fake_confirmation">
              {INCIDENT_TYPE_LABELS.fake_confirmation[language]}
            </option>
            <option value="other_suspicious">
              {INCIDENT_TYPE_LABELS.other_suspicious[language]}
            </option>
          </select>
        </label>

        {viewMode === 'map' && (
          <button
            type="button"
            onClick={() => setShowHeatOverlay((prev) => !prev)}
            aria-pressed={showHeatOverlay}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded border text-xs font-semibold transition-colors cursor-pointer ${
              showHeatOverlay
                ? 'bg-high-risk-container/60 border-high-risk/40 text-on-high-risk-container'
                : 'bg-surface-secondary border-outline-variant text-text-secondary hover:text-on-surface'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {showHeatOverlay ? t.map.heatmapOverlayOn : t.map.heatmapOverlayOff}
            </span>
          </button>
        )}

        <span className="ml-auto text-xs font-semibold text-text-secondary tabular-nums">
          {t.map.showingClusters.replace('{count}', String(filteredIncidents.length))}
        </span>
      </section>

      {viewMode === 'heatmap' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Thermal District Heatmap Canvas */}
          <section className="xl:col-span-8 bg-surface-card border border-outline-variant rounded-md p-4 sm:p-5 shadow-sm flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-base font-semibold text-on-surface">
                  {t.map.districtRiskTitle}
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  {t.map.districtRiskSub}
                </p>
              </div>
            </div>

            <div className="relative">
              <svg
                viewBox={`${vx} ${vy} ${vw} ${vh}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-96 rounded bg-surface-secondary border border-outline-variant touch-none cursor-grab active:cursor-grabbing select-none"
                role="img"
                aria-label="Hyperlocal district threat density heatmap"
              >
                <defs>
                  <radialGradient id="heat-critical" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#DC2626" stopOpacity="0.68" />
                    <stop offset="45%" stopColor="#F59E0B" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="heat-elevated" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.58" />
                    <stop offset="55%" stopColor="#FBBF24" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="heat-moderate" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.48" />
                    <stop offset="60%" stopColor="#38BDF8" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                  </radialGradient>
                  <pattern
                    id="micro-sector-grid"
                    width="48"
                    height="48"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 48 0 L 0 0 0 48"
                      fill="none"
                      stroke="#CBD5E1"
                      strokeWidth="0.7"
                      strokeOpacity="0.55"
                    />
                  </pattern>
                </defs>

                {/* ~300m Spatial Micro-Grid */}
                <rect
                  x="-200"
                  y="-120"
                  width="1040"
                  height="620"
                  fill="url(#micro-sector-grid)"
                />

                {/* Neighbourhood Arterial Corridors */}
                <path
                  d="M-120 90 H760 M-120 190 H760 M-120 290 H760 M140 -80 V460 M320 -80 V460 M490 -80 V460"
                  stroke="#CBD5E1"
                  strokeWidth="1.8"
                  fill="none"
                />
                <path
                  d="M20 360 Q240 220 340 180 T640 40"
                  stroke="#94A3B8"
                  strokeWidth="2.5"
                  fill="none"
                />

                {/* Thermal Blooms per District Risk Cluster */}
                {districtClusters.map((cluster) => {
                  const tone = tierTone(cluster.riskTier);
                  const bloomRadius = 52 + cluster.heatIntensity * 0.65;
                  const isSelected = activeDistrict?.id === cluster.id;

                  return (
                    <g
                      key={cluster.id}
                      className="cursor-pointer"
                      onClick={() => {
                        if (!dragRef.current.moved) {
                          setActiveDistrictId(cluster.id);
                        }
                      }}
                    >
                      <circle
                        cx={cluster.mapX}
                        cy={cluster.mapY}
                        r={bloomRadius}
                        fill={`url(#${tone.gradientId})`}
                      />
                      <circle
                        cx={cluster.mapX}
                        cy={cluster.mapY}
                        r={isSelected ? 26 : 21}
                        fill={tone.coreColor}
                        fillOpacity="0.18"
                        stroke={tone.coreColor}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                        strokeDasharray={isSelected ? undefined : '4 3'}
                      />
                      <circle
                        cx={cluster.mapX}
                        cy={cluster.mapY}
                        r={12}
                        fill={tone.coreColor}
                      />
                      <text
                        x={cluster.mapX}
                        y={cluster.mapY + 3.5}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fill="#FFFFFF"
                      >
                        {cluster.heatIntensity}
                      </text>
                      <text
                        x={cluster.mapX}
                        y={cluster.mapY - 29}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="#0F172A"
                      >
                        {language === 'ta' ? cluster.zoneTa : cluster.zoneEn}
                      </text>
                    </g>
                  );
                })}

                {/* Alert Radius Ring & Your Shop Marker */}
                <circle
                  cx="320"
                  cy="190"
                  r={ringRadius}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="1.5"
                  strokeDasharray="6 4"
                />
                <rect
                  x="312"
                  y="182"
                  width="16"
                  height="16"
                  rx="4"
                  fill="#2563EB"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </svg>

              {/* Floating Zoom & Pan Controls */}
              <div className="absolute top-3 right-3 flex flex-col gap-1.5 bg-surface-card/95 border border-outline-variant rounded-md p-1.5 shadow-sm">
                <button
                  type="button"
                  onClick={handleZoomIn}
                  aria-label={t.map.zoomIn}
                  title={t.map.zoomIn}
                  className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-secondary cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleZoomOut}
                  aria-label={t.map.zoomOut}
                  title={t.map.zoomOut}
                  className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-secondary cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label={t.map.resetView}
                  title={t.map.resetView}
                  className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-secondary cursor-pointer border-t border-outline-variant pt-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="absolute bottom-3 left-3 bg-surface-card/95 border border-outline-variant rounded px-2.5 py-1 text-[11px] font-medium text-text-secondary flex items-center gap-2 shadow-xs pointer-events-none">
                <Move className="w-3.5 h-3.5 text-primary" />
                <span>{t.map.dragHint}</span>
                <span className="font-mono font-semibold text-on-surface tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
              </div>
            </div>

            {/* Thermal Legend */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                  <span className="w-3 h-3 rounded-full bg-high-risk" />
                  {t.map.heatCritical}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                  <span className="w-3 h-3 rounded-full bg-warning" />
                  {t.map.heatElevated}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                  <span className="w-3 h-3 rounded-full bg-info" />
                  {t.map.heatModerate}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                  <span className="w-3 h-3 rounded-sm bg-primary" />
                  {t.map.yourShopZone}
                </span>
              </div>
              <span className="font-medium text-text-secondary">
                {t.map.privacyNote}
              </span>
            </div>

            {/* Selected District Drill-Down Bar */}
            {activeDistrict && (
              <div className="bg-surface border border-outline-variant rounded-md p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-title text-sm sm:text-base font-semibold text-on-surface">
                        {language === 'ta'
                          ? activeDistrict.districtTa
                          : activeDistrict.districtEn}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          tierTone(activeDistrict.riskTier).badge
                        }`}
                      >
                        {getRiskTierLabel(activeDistrict.riskTier, language)}
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary mt-1">
                      {t.map.densityIndexLabel}:{' '}
                      <strong className="font-mono text-on-surface tabular-nums">
                        {activeDistrict.heatIntensity}/100
                      </strong>{' '}
                      · {t.map.peakWindowLabel}:{' '}
                      <strong className="font-mono text-on-surface tabular-nums">
                        {activeDistrict.peakWindow}
                      </strong>{' '}
                      · {t.map.dominantMethodLabel}:{' '}
                      <strong className="text-on-surface">
                        {getTechniqueLabel(activeDistrict.dominantTechnique, language)}
                      </strong>
                    </p>
                  </div>
                </div>

                {activeDistrict.incidents.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-outline-variant">
                    {activeDistrict.incidents.map((inc) => (
                      <button
                        key={inc.id}
                        type="button"
                        onClick={() => setSelectedIncidentId(inc.id)}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-outline-variant bg-surface-card hover:border-primary text-xs cursor-pointer"
                      >
                        <span className="font-mono font-semibold text-primary">
                          {inc.id}
                        </span>
                        <span className="text-on-surface font-medium">
                          {INCIDENT_TYPE_LABELS[inc.type][language]}
                        </span>
                        <StatusBadge status={inc.status} language={language} compact />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Right Rail: Ranked District Risk Clusters */}
          <aside className="xl:col-span-4 bg-surface-card border border-outline-variant rounded-md p-5 sm:p-6 shadow-sm flex flex-col gap-4">
            <h2 className="font-title text-lg font-semibold text-on-surface">
              {t.map.districtRiskTitle}
            </h2>

            <div className="flex flex-col gap-3">
              {districtClusters.map((cluster) => {
                const selected = activeDistrict?.id === cluster.id;
                const tone = tierTone(cluster.riskTier);
                return (
                  <button
                    key={cluster.id}
                    type="button"
                    onClick={() => setActiveDistrictId(cluster.id)}
                    className={`w-full text-left border rounded-md p-3.5 flex flex-col gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'border-primary bg-primary-container/20'
                        : 'border-outline-variant hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-title text-sm font-semibold text-on-surface">
                          {language === 'ta' ? cluster.districtTa : cluster.districtEn}
                        </p>
                        <p className="text-xs text-text-secondary mt-0.5">
                          {getRiskTierLabel(cluster.riskTier, language)}
                        </p>
                      </div>
                      <span className={`font-mono text-sm font-bold tabular-nums ${tone.text}`}>
                        {cluster.heatIntensity}/100
                      </span>
                    </div>

                    <div className="w-full h-2 rounded bg-surface-secondary overflow-hidden">
                      <div
                        className={`h-full rounded ${tone.bar}`}
                        style={{ width: `${cluster.heatIntensity}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary">
                      <span className="tabular-nums">
                        {cluster.corroborationsTotal} {t.map.corroborationsLabel} ·{' '}
                        {cluster.incidentCount}{' '}
                        {language === 'ta' ? 'நேரலை' : 'active'}
                      </span>
                      <span className="font-mono tabular-nums">{cluster.peakWindow}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      ) : viewMode === 'map' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <section className="xl:col-span-8 bg-surface-card border border-outline-variant rounded-md p-4 shadow-sm flex flex-col gap-4">
            <div className="relative">
              <svg
                viewBox={`${vx} ${vy} ${vw} ${vh}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-96 rounded bg-surface-secondary border border-outline-variant touch-none cursor-grab active:cursor-grabbing select-none"
                role="img"
                aria-label="Geospatial fraud hotspot map"
              >
                <defs>
                  <radialGradient id="overlay-critical" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#DC2626" stopOpacity="0.45" />
                    <stop offset="60%" stopColor="#F59E0B" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="overlay-elevated" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="overlay-moderate" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Subtle neighbourhood grid & arterial roads */}
                <path
                  d="M-120 90 H760 M-120 190 H760 M-120 290 H760 M140 -80 V460 M320 -80 V460 M490 -80 V460"
                  stroke="#CBD5E1"
                  strokeWidth="2"
                  fill="none"
                />
                <path
                  d="M20 360 Q240 220 340 180 T640 40"
                  stroke="#94A3B8"
                  strokeWidth="3"
                  fill="none"
                />

                {/* Optional District Risk Thermal Blooms under Cluster Markers */}
                {showHeatOverlay &&
                  districtClusters.map((cluster) => {
                    const grad =
                      cluster.riskTier === 'critical'
                        ? 'overlay-critical'
                        : cluster.riskTier === 'elevated'
                          ? 'overlay-elevated'
                          : 'overlay-moderate';
                    return (
                      <circle
                        key={`heat-${cluster.id}`}
                        cx={cluster.mapX}
                        cy={cluster.mapY}
                        r={46 + cluster.heatIntensity * 0.55}
                        fill={`url(#${grad})`}
                        pointerEvents="none"
                      />
                    );
                  })}

                {/* Neighbourhood zone reference labels */}
                <text x="195" y="98" fontSize="10" fill="#64748B" fontWeight="600">
                  Panagal Park
                </text>
                <text x="345" y="142" fontSize="10" fill="#64748B" fontWeight="600">
                  Ranganathan St
                </text>
                <text x="155" y="268" fontSize="10" fill="#64748B" fontWeight="600">
                  Pondy Bazaar
                </text>
                <text x="415" y="280" fontSize="10" fill="#64748B" fontWeight="600">
                  Mambalam
                </text>

                {/* Radius Privacy Zone Ring */}
                <circle
                  cx="320"
                  cy="190"
                  r={ringRadius}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="1.5"
                  strokeDasharray="6 4"
                />

                {/* Hotspot Clusters (~300m generalized rings) */}
                {filteredIncidents.map((inc) => {
                  const palette = colorForStatus(inc.status);
                  const isSelected = activeClusterId === inc.id;
                  const clusterRadius =
                    inc.status === 'verified' ? 54 : inc.status === 'under_review' ? 42 : 32;
                  return (
                    <g
                      key={inc.id}
                      className="cursor-pointer"
                      onClick={() => {
                        if (!dragRef.current.moved) {
                          setActiveClusterId(inc.id);
                        }
                      }}
                      onDoubleClick={() => setSelectedIncidentId(inc.id)}
                    >
                      <circle
                        cx={inc.mapX}
                        cy={inc.mapY}
                        r={isSelected ? clusterRadius + 6 : clusterRadius}
                        fill={palette.fill}
                        fillOpacity="0.72"
                        stroke={palette.stroke}
                        strokeWidth={isSelected ? 3 : 2}
                      />
                      <circle
                        cx={inc.mapX}
                        cy={inc.mapY}
                        r={isSelected ? 11 : 9}
                        fill={palette.dot}
                      />
                    </g>
                  );
                })}

                {/* Your Shop Zone */}
                <rect x="312" y="182" width="16" height="16" rx="4" fill="#2563EB" />
              </svg>

              {/* Floating Zoom & Pan Controls */}
              <div className="absolute top-3 right-3 flex flex-col gap-1.5 bg-surface-card/95 border border-outline-variant rounded-md p-1.5 shadow-sm">
                <button
                  type="button"
                  onClick={handleZoomIn}
                  aria-label={t.map.zoomIn}
                  title={t.map.zoomIn}
                  className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-secondary cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleZoomOut}
                  aria-label={t.map.zoomOut}
                  title={t.map.zoomOut}
                  className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-secondary cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label={t.map.resetView}
                  title={t.map.resetView}
                  className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-secondary cursor-pointer border-t border-outline-variant pt-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Bottom-left Pan/Zoom Hint Pill */}
              <div className="absolute bottom-3 left-3 bg-surface-card/95 border border-outline-variant rounded px-2.5 py-1 text-[11px] font-medium text-text-secondary flex items-center gap-2 shadow-xs pointer-events-none">
                <Move className="w-3.5 h-3.5 text-primary" />
                <span>{t.map.dragHint}</span>
                <span className="font-mono font-semibold text-on-surface tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
              </div>
            </div>

            {activeCluster && (
              <div className="bg-surface border border-primary/30 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">
                      {activeCluster.id}
                    </span>
                    <span className="text-sm font-semibold text-on-surface">
                      {activeCluster.zone}
                    </span>
                    <StatusBadge
                      status={activeCluster.status}
                      language={language}
                      compact
                    />
                  </div>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {INCIDENT_TYPE_LABELS[activeCluster.type][language]} ·{' '}
                    {activeCluster.distanceLabel} · {activeCluster.reportsCount}{' '}
                    {t.merchantSecondary.reportsSuffix}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedIncidentId(activeCluster.id)}
                  className="px-3.5 py-1.5 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-on-primary-container cursor-pointer"
                >
                  {t.merchantSecondary.viewDetails}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                  <span className="w-3 h-3 rounded-full bg-high-risk" />
                  {STATUS_LABELS.verified[language]}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                  <span className="w-3 h-3 rounded-full bg-warning" />
                  {STATUS_LABELS.under_review[language]}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                  <span className="w-3 h-3 rounded-full bg-info" />
                  {STATUS_LABELS.low_confidence[language]}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                  <span className="w-3 h-3 rounded-sm bg-primary" />
                  {t.map.yourShopZone}
                </span>
              </div>
              <span className="text-xs font-medium text-text-secondary">
                {t.map.privacyNote}
              </span>
            </div>
          </section>

          <aside className="xl:col-span-4 bg-surface-card border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
            <h2 className="font-title text-lg font-semibold text-on-surface">
              {t.map.clustersTitle}
            </h2>

            {filteredIncidents.length === 0 ? (
              <p className="text-sm text-text-secondary py-6 text-center">
                {t.map.noMatches}
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {filteredIncidents.map((inc) => {
                  const selected = activeClusterId === inc.id;
                  return (
                    <article
                      key={inc.id}
                      onClick={() => {
                        setActiveClusterId(inc.id);
                        setSelectedIncidentId(inc.id);
                      }}
                      className={`border rounded p-4 flex flex-col gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'border-primary bg-primary-container/25'
                          : 'border-outline-variant hover:border-primary/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-title text-sm font-semibold text-on-surface">
                          {inc.zone}
                        </span>
                        <StatusBadge status={inc.status} language={language} compact />
                      </div>
                      <p className="text-sm text-text-secondary">
                        {inc.reportsCount}{' '}
                        {language === 'ta'
                          ? 'புகார்கள்'
                          : inc.reportsCount === 1
                            ? 'report'
                            : 'reports'}{' '}
                        ·{' '}
                        {language === 'ta'
                          ? INCIDENT_TYPE_LABELS[inc.type].shortTa
                          : INCIDENT_TYPE_LABELS[inc.type].shortEn}{' '}
                        · {inc.distanceLabel}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      ) : (
        <section className="bg-surface-card border border-outline-variant rounded-md shadow-sm overflow-hidden">
          {filteredIncidents.length === 0 ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              {t.map.noMatches}
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {filteredIncidents.map((inc) => (
                <div
                  key={inc.id}
                  onClick={() => setSelectedIncidentId(inc.id)}
                  className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-surface cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {inc.id}
                      </span>
                      <span className="text-sm font-semibold text-on-surface">
                        {inc.zone}
                      </span>
                    </div>
                    <p className="text-sm text-text-secondary mt-0.5">
                      {INCIDENT_TYPE_LABELS[inc.type][language]} · {inc.distanceLabel} ·{' '}
                      {inc.timeAgoLabel}
                    </p>
                  </div>
                  <StatusBadge status={inc.status} language={language} />
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
