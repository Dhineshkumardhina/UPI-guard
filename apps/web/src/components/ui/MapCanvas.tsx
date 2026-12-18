import type { ZoneCluster } from '@/types/domain';

interface MapCanvasProps {
  clusters: ZoneCluster[];
  selectedClusterId?: string | null;
  onSelectCluster?: (cluster: ZoneCluster) => void;
  compact?: boolean;
  radiusLabel?: string;
}

export function MapCanvas({
  clusters,
  selectedClusterId,
  onSelectCluster,
  compact = false,
  radiusLabel = '2 km Radius',
}: MapCanvasProps) {
  return (
    <div className="flex flex-col gap-3">
      <svg
        viewBox="0 0 640 380"
        className={`w-full rounded-lg bg-surface-secondary border border-outline-variant ${
          compact ? 'h-48' : 'h-80 sm:h-96'
        }`}
        role="img"
        aria-label={`Geospatial fraud hotspot map (${radiusLabel})`}
      >
        {/* Neighbourhood road grid matching approved Stitch design */}
        <path
          d="M0 90 H640 M0 190 H640 M0 290 H640 M140 0 V380 M320 0 V380 M490 0 V380"
          stroke="#CBD5E1"
          strokeWidth="2"
          fill="none"
        />
        <path
          d="M60 340 Q240 220 340 180 T600 60"
          stroke="#94A3B8"
          strokeWidth="3"
          fill="none"
        />

        {/* Privacy zone radius ring */}
        <circle
          cx="320"
          cy="190"
          r="145"
          fill="none"
          stroke="#2563EB"
          strokeWidth="1.5"
          strokeDasharray="6 4"
        />

        {/* Zone clusters */}
        {clusters.map((cluster) => {
          const isSelected = selectedClusterId === cluster.id;
          const fill =
            cluster.status === 'verified'
              ? '#FFEDEA'
              : cluster.status === 'under_review'
                ? '#FFEEDE'
                : '#E5F2FF';
          const stroke =
            cluster.status === 'verified'
              ? '#DC2626'
              : cluster.status === 'under_review'
                ? '#F59E0B'
                : '#0EA5E9';

          return (
            <g
              key={cluster.id}
              onClick={() => onSelectCluster?.(cluster)}
              className={onSelectCluster ? 'cursor-pointer' : undefined}
              role={onSelectCluster ? 'button' : undefined}
              tabIndex={onSelectCluster ? 0 : undefined}
              aria-label={`${cluster.zoneName}: ${cluster.incidentCount} reports`}
              onKeyDown={(e) => {
                if (onSelectCluster && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectCluster(cluster);
                }
              }}
            >
              <circle
                cx={cluster.mapCoords.x}
                cy={cluster.mapCoords.y}
                r={cluster.mapCoords.r}
                fill={fill}
                fillOpacity={isSelected ? '0.92' : '0.75'}
                stroke={stroke}
                strokeWidth={isSelected ? '3' : '2'}
              />
              <circle
                cx={cluster.mapCoords.x}
                cy={cluster.mapCoords.y}
                r={isSelected ? '11' : '9'}
                fill={stroke}
              />
            </g>
          );
        })}

        {/* Merchant shop approximate zone marker */}
        <rect x="312" y="182" width="16" height="16" rx="4" fill="#2563EB" />
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-on-surface">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-high-risk" />
            Verified Incident
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-warning" />
            Under Review
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-info" />
            Low Confidence
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-primary" />
            Your Shop Zone
          </span>
        </div>
        {!compact ? (
          <span className="text-xs font-medium text-text-secondary">
            Coordinates generalized to ~500 m zones · {radiusLabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}
