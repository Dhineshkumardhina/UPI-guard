import { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { Language } from '../types';
import { getText } from '../i18n';
import {
  formatProbeClock,
  GatewayHealthState,
  sampleGatewayStatuses,
  UpiGatewayProvider,
} from '../utils/gatewayStatus';

function getStatusPresentation(
  status: GatewayHealthState,
  t: ReturnType<typeof getText>
) {
  if (status === 'degraded') {
    return {
      label: t.gatewayStatus.statusDegraded,
      badgeClass: 'bg-high-risk-container text-on-high-risk-container',
      barClass: 'bg-high-risk',
      Icon: AlertTriangle,
    };
  }
  if (status === 'delayed') {
    return {
      label: t.gatewayStatus.statusDelayed,
      badgeClass: 'bg-warning-container text-on-warning-container',
      barClass: 'bg-warning',
      Icon: Clock,
    };
  }
  return {
    label: t.gatewayStatus.statusOperational,
    badgeClass: 'bg-safe-container text-on-safe-container',
    barClass: 'bg-safe',
    Icon: CheckCircle2,
  };
}

export function BankGatewayStatusWidget({
  language,
  compact = false,
  onReportFakeCredit,
}: {
  language: Language;
  compact?: boolean;
  onReportFakeCredit?: () => void;
}) {
  const t = getText(language);
  const [probeIndex, setProbeIndex] = useState(0);
  const [isProbing, setIsProbing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastChecked, setLastChecked] = useState(() => formatProbeClock(new Date()));
  const [selectedId, setSelectedId] = useState<UpiGatewayProvider['id']>('gpay');

  const gateways = sampleGatewayStatuses(probeIndex);
  const selectedGateway =
    gateways.find((g) => g.id === selectedId) ?? gateways[0];
  const delayedGateways = gateways.filter((g) => g.status !== 'operational');

  const runLiveCheck = () => {
    setIsProbing(true);
    setTimeout(() => {
      setProbeIndex((prev) => prev + 1);
      setLastChecked(formatProbeClock(new Date()));
      setIsProbing(false);
    }, 260);
  };

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => {
      setProbeIndex((prev) => prev + 1);
      setLastChecked(formatProbeClock(new Date()));
    }, 15000);
    return () => clearInterval(timer);
  }, [autoRefresh]);

  if (compact) {
    return (
      <section
        aria-label={t.gatewayStatus.title}
        className="bg-surface-card border border-outline-variant rounded-xl p-3.5 shadow-sm flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-title text-sm font-semibold text-on-surface truncate">
              {t.gatewayStatus.title}
            </h3>
            <p className="font-mono text-[10px] text-text-secondary tabular-nums">
              {t.gatewayStatus.lastCheckedLabel}: {lastChecked}
            </p>
          </div>
          <button
            type="button"
            onClick={runLiveCheck}
            disabled={isProbing}
            aria-label={t.gatewayStatus.checkNowBtn}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-outline-variant bg-surface text-[11px] font-semibold text-on-surface hover:bg-surface-secondary cursor-pointer shrink-0"
          >
            <RefreshCw
              className={`w-3 h-3 text-primary ${isProbing ? 'animate-spin' : ''}`}
            />
            <span>{isProbing ? t.gatewayStatus.checkingBtn : t.gatewayStatus.checkNowBtn}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {gateways.map((gw) => {
            const meta = getStatusPresentation(gw.status, t);
            const StatusIcon = meta.Icon;
            return (
              <div
                key={gw.id}
                className="rounded-lg border border-outline-variant bg-surface p-2.5 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-on-surface">
                    {gw.shortLabel}
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-text-secondary tabular-nums">
                    {gw.uptimePercent}%
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 self-start px-1.5 py-0.5 rounded text-[10px] font-semibold ${meta.badgeClass}`}
                >
                  <StatusIcon className="w-3 h-3 shrink-0" />
                  <span>{meta.label}</span>
                </span>
                <p className="font-mono text-[10px] text-text-muted truncate tabular-nums">
                  {gw.handles.slice(0, 2).join(' · ')} · {gw.latencyMs} ms
                </p>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-text-secondary leading-snug">
          {delayedGateways.length > 0
            ? `${delayedGateways.map((d) => d.shortLabel).join(', ')}: ${t.gatewayStatus.delayWarningHint}`
            : t.gatewayStatus.allOperationalHint}
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label={t.gatewayStatus.title}
      className="bg-surface-card border border-outline-variant rounded-md p-5 sm:p-6 shadow-sm flex flex-col gap-4"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <Activity className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <h2 className="font-title text-lg font-semibold text-on-surface">
              {t.gatewayStatus.title}
            </h2>
          </div>
          <p className="text-sm text-text-secondary mt-0.5">
            {t.gatewayStatus.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <span className="font-mono text-xs text-text-secondary tabular-nums">
            {t.gatewayStatus.lastCheckedLabel}:{' '}
            <strong className="text-on-surface">{lastChecked}</strong>
          </span>

          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            className={`px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              autoRefresh
                ? 'border-primary/40 bg-primary-container/50 text-on-primary-container'
                : 'border-outline-variant bg-surface text-text-secondary hover:text-on-surface'
            }`}
          >
            {t.gatewayStatus.autoRefreshLabel}
          </button>

          <button
            type="button"
            onClick={runLiveCheck}
            disabled={isProbing}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-deep-navy text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-70"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isProbing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isProbing ? t.gatewayStatus.checkingBtn : t.gatewayStatus.checkNowBtn}
            </span>
          </button>
        </div>
      </div>

      {/* 4 UPI PSP Rail Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {gateways.map((gw) => {
          const meta = getStatusPresentation(gw.status, t);
          const StatusIcon = meta.Icon;
          const isSelected = selectedGateway.id === gw.id;

          return (
            <button
              key={gw.id}
              type="button"
              onClick={() => setSelectedId(gw.id)}
              className={`text-left rounded-md border p-4 flex flex-col gap-3 transition-colors cursor-pointer ${
                isSelected
                  ? 'border-primary bg-primary-container/15'
                  : 'border-outline-variant bg-surface hover:bg-surface-secondary/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded text-white text-xs font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: gw.accentHex }}
                  >
                    {gw.shortLabel.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="font-title text-sm font-semibold text-on-surface truncate">
                      {gw.name}
                    </p>
                    <p className="text-[11px] text-text-secondary truncate">
                      {gw.partnerBanks}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold ${meta.badgeClass}`}
                >
                  <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{meta.label}</span>
                </span>
                <span className="font-mono text-xs font-semibold text-on-surface tabular-nums">
                  {gw.latencyMs} ms
                </span>
              </div>

              {/* Uptime bar + numeric figure */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-text-secondary">
                    {t.gatewayStatus.uptimeLabel}
                  </span>
                  <span className="font-mono font-bold text-on-surface tabular-nums">
                    {gw.uptimePercent.toFixed(2)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-secondary overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${meta.barClass}`}
                    style={{ width: `${Math.min(100, gw.uptimePercent)}%` }}
                  />
                </div>
              </div>

              <p className="font-mono text-[11px] text-text-secondary truncate">
                {gw.handles.join(' · ')}
              </p>
            </button>
          );
        })}
      </div>

      {/* Selected Handle Breakdown & Counter Guidance Strip */}
      <div
        className={`rounded-md border px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          delayedGateways.length > 0
            ? 'bg-warning-container/45 border-warning/40 text-on-warning-container'
            : 'bg-surface border-outline-variant text-on-surface-secondary'
        }`}
      >
        <div className="text-xs leading-relaxed min-w-0">
          <p className="font-semibold text-on-surface">
            {selectedGateway.name} ({selectedGateway.handles.join(', ')}) ·{' '}
            <span className="font-mono tabular-nums">
              {selectedGateway.uptimePercent.toFixed(2)}%
            </span>{' '}
            ·{' '}
            <span className="font-mono tabular-nums">{selectedGateway.latencyMs} ms</span>
          </p>
          <p className="mt-0.5 text-text-secondary">
            <strong className="text-on-surface mr-1">
              {t.gatewayStatus.counterTipLabel}:
            </strong>
            {delayedGateways.length > 0
              ? `${delayedGateways.map((d) => d.shortLabel).join(', ')} — ${t.gatewayStatus.delayWarningHint}`
              : t.gatewayStatus.allOperationalHint}
          </p>
        </div>

        {onReportFakeCredit && (
          <button
            type="button"
            onClick={onReportFakeCredit}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-high-risk/40 bg-surface-card text-high-risk text-xs font-semibold hover:bg-high-risk-container/40 cursor-pointer whitespace-nowrap shrink-0 self-start md:self-center"
          >
            <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
            <span>{t.gatewayStatus.reportMismatchBtn}</span>
          </button>
        )}
      </div>
    </section>
  );
}
