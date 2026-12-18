export type GatewayHealthState = 'operational' | 'delayed' | 'degraded';

export interface UpiGatewayProvider {
  id: 'gpay' | 'phonepe' | 'paytm' | 'bhim';
  name: string;
  shortLabel: string;
  handles: string[];
  partnerBanks: string;
  status: GatewayHealthState;
  uptimePercent: number;
  latencyMs: number;
  accentHex: string;
}

const BASE_GATEWAYS: Omit<UpiGatewayProvider, 'status' | 'uptimePercent' | 'latencyMs'>[] = [
  {
    id: 'gpay',
    name: 'Google Pay (GPay)',
    shortLabel: 'GPay',
    handles: ['@okaxis', '@okicici', '@oksbi', '@okhdfcbank'],
    partnerBanks: 'Axis · ICICI · SBI · HDFC',
    accentHex: '#2563EB',
  },
  {
    id: 'phonepe',
    name: 'PhonePe UPI',
    shortLabel: 'PhonePe',
    handles: ['@ybl', '@ibl', '@axl'],
    partnerBanks: 'Yes Bank · ICICI · Axis',
    accentHex: '#0F172A',
  },
  {
    id: 'paytm',
    name: 'Paytm UPI',
    shortLabel: 'Paytm',
    handles: ['@ptsbi', '@pthdfc', '@ptaxis', '@ptyes'],
    partnerBanks: 'SBI · HDFC · Axis · Yes Bank',
    accentHex: '#0EA5E9',
  },
  {
    id: 'bhim',
    name: 'BHIM (NPCI)',
    shortLabel: 'BHIM',
    handles: ['@upi'],
    partnerBanks: 'NPCI Direct PSP Rail',
    accentHex: '#16A34A',
  },
];

export function sampleGatewayStatuses(probeIndex = 0): UpiGatewayProvider[] {
  // Realistic time-varying + probe-responsive health indicators for major UPI PSP handles
  const cycle = probeIndex % 4;

  return BASE_GATEWAYS.map((base) => {
    let status: GatewayHealthState = 'operational';
    let uptimePercent = 99.94;
    let latencyMs = 195;

    if (base.id === 'gpay') {
      const jitter = ((probeIndex * 17) % 45) - 18;
      latencyMs = 188 + jitter;
      uptimePercent = Number((99.95 - (probeIndex % 3) * 0.02).toFixed(2));
    } else if (base.id === 'phonepe') {
      const jitter = ((probeIndex * 23) % 52) - 20;
      latencyMs = 210 + jitter;
      uptimePercent = Number((99.91 - (probeIndex % 2) * 0.03).toFixed(2));
      if (cycle === 2) {
        status = 'delayed';
        latencyMs = 690 + (probeIndex % 90);
        uptimePercent = 97.62;
      }
    } else if (base.id === 'paytm') {
      const jitter = ((probeIndex * 19) % 60) - 22;
      latencyMs = 245 + jitter;
      uptimePercent = 99.48;
      if (cycle === 1) {
        status = 'delayed';
        latencyMs = 820 + (probeIndex % 110);
        uptimePercent = 96.84;
      } else if (cycle === 3) {
        status = 'degraded';
        latencyMs = 1480 + (probeIndex % 140);
        uptimePercent = 93.15;
      }
    } else if (base.id === 'bhim') {
      const jitter = ((probeIndex * 13) % 36) - 14;
      latencyMs = 172 + jitter;
      uptimePercent = Number((99.97 - (probeIndex % 2) * 0.01).toFixed(2));
    }

    return {
      ...base,
      status,
      uptimePercent,
      latencyMs,
    };
  });
}

export function formatProbeClock(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
