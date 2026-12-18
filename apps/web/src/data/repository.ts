import {
  DEV_ALERTS_FIXTURE,
  DEV_ANALYTICS_FIXTURE,
  DEV_AUDIT_LOGS_FIXTURE,
  DEV_CLUSTERS_FIXTURE,
  DEV_COMMUNITY_FIXTURE,
  DEV_INCIDENTS_FIXTURE,
  DEV_MERCHANTS_FIXTURE,
} from '@/data/fixtures';
import type {
  AnalyticsSnapshot,
  AuditLogRecord,
  CommunityAlertRecord,
  CommunityUpdate,
  FraudIncidentRecord,
  IncidentStatus,
  ManagedMerchantRecord,
  NewIncidentInput,
  ZoneCluster,
} from '@/types/domain';

/**
 * Isolated Development Fixture Data Layer.
 * Replace each method with typed fetch() calls to VITE_API_BASE_URL (/api/v1/*)
 * as Phase 1–2 backend endpoints come online.
 */
const SIMULATED_DELAY_MS = 160;

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => {
    window.setTimeout(() => resolve(value), SIMULATED_DELAY_MS);
  });
}

// In-memory dev session state so UI interactions work predictably during development
let incidentsStore: FraudIncidentRecord[] = [...DEV_INCIDENTS_FIXTURE];
let alertsStore: CommunityAlertRecord[] = [...DEV_ALERTS_FIXTURE];
let merchantsStore: ManagedMerchantRecord[] = [...DEV_MERCHANTS_FIXTURE];
let auditStore: AuditLogRecord[] = [...DEV_AUDIT_LOGS_FIXTURE];
let communityStore: CommunityUpdate[] = [...DEV_COMMUNITY_FIXTURE];

export const merchantRepository = {
  async getDashboardData(): Promise<{
    incidents: FraudIncidentRecord[];
    alerts: CommunityAlertRecord[];
    clusters: ZoneCluster[];
  }> {
    return delay({
      incidents: [...incidentsStore],
      alerts: alertsStore.filter((a) => a.status === 'published'),
      clusters: [...DEV_CLUSTERS_FIXTURE],
    });
  },

  async getNearbyAlerts(): Promise<CommunityAlertRecord[]> {
    return delay(alertsStore.filter((a) => a.status === 'published'));
  },

  async getMapData(): Promise<{
    clusters: ZoneCluster[];
    incidents: FraudIncidentRecord[];
  }> {
    return delay({
      clusters: [...DEV_CLUSTERS_FIXTURE],
      incidents: [...incidentsStore],
    });
  },

  async getMerchantIncidents(): Promise<FraudIncidentRecord[]> {
    return delay(incidentsStore.filter((i) => i.reportedByCurrentMerchant));
  },

  async getCommunityUpdates(): Promise<CommunityUpdate[]> {
    return delay([...communityStore]);
  },

  async markCommunityHelpful(updateId: string): Promise<CommunityUpdate[]> {
    communityStore = communityStore.map((u) =>
      u.id === updateId ? { ...u, helpfulCount: u.helpfulCount + 1 } : u,
    );
    return delay([...communityStore]);
  },

  async submitIncident(input: NewIncidentInput): Promise<FraudIncidentRecord> {
    const num = 4822 + incidentsStore.length;
    const amountNum = Number(input.amountInr.replace(/[^0-9.]/g, ''));
    const categoryLabels: Record<NewIncidentInput['categoryCode'], string> = {
      fake_screenshot: 'Fake UPI Payment Screenshot',
      not_received: 'Payment Not Received',
      suspicious_behaviour: 'Suspicious Payment Behaviour',
      fake_confirmation: 'Fake Payment Confirmation',
      qr_swap: 'QR Sticker Swap Attempt',
    };

    const created: FraudIncidentRecord = {
      id: `inc-${num}`,
      referenceCode: `UG-2026-${num}`,
      categoryCode: input.categoryCode,
      categoryLabel: categoryLabels[input.categoryCode],
      scamTechnique: input.scamTechnique,
      occurredAt: `${input.date}T${input.time}:00Z`,
      timeAgo: 'Just now',
      zone: input.zone,
      city: 'Chennai',
      distanceMeters: 50,
      amountPaise: Number.isFinite(amountNum) && amountNum > 0 ? Math.round(amountNum * 100) : null,
      utrMasked: input.utrReference.trim()
        ? `****${input.utrReference.trim().slice(-4)}`
        : null,
      description: input.description.trim(),
      status: 'under_review',
      confidenceScore: 52,
      confidenceBand: 'medium',
      corroborationCount: 1,
      reportedByCurrentMerchant: true,
      merchantRef: 'MRC-TN-001',
      evidenceStatus: input.evidenceFileName ? 'clean' : 'none',
      evidenceFileName: input.evidenceFileName,
      mapCoords: { x: 320, y: 190 },
    };

    incidentsStore = [created, ...incidentsStore];
    return delay(created);
  },
};

export const adminRepository = {
  async getOverviewData(): Promise<{
    incidents: FraudIncidentRecord[];
    alerts: CommunityAlertRecord[];
    merchants: ManagedMerchantRecord[];
    clusters: ZoneCluster[];
  }> {
    return delay({
      incidents: [...incidentsStore],
      alerts: [...alertsStore],
      merchants: [...merchantsStore],
      clusters: [...DEV_CLUSTERS_FIXTURE],
    });
  },

  async getAllIncidents(): Promise<FraudIncidentRecord[]> {
    return delay([...incidentsStore]);
  },

  async getIncidentById(incidentId: string): Promise<FraudIncidentRecord | null> {
    const found = incidentsStore.find((i) => i.id === incidentId || i.referenceCode === incidentId);
    return delay(found ?? null);
  },

  async updateIncidentStatus(
    incidentId: string,
    newStatus: IncidentStatus,
    rationale: string,
    actorName: string,
  ): Promise<FraudIncidentRecord | null> {
    let updated: FraudIncidentRecord | null = null;
    incidentsStore = incidentsStore.map((inc) => {
      if (inc.id === incidentId) {
        updated = { ...inc, status: newStatus };
        return updated;
      }
      return inc;
    });

    if (updated) {
      auditStore = [
        {
          id: `aud-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actorName,
          actorRole: 'admin',
          action: 'incident.status.changed',
          resourceType: 'fraud_incidents',
          resourceId: (updated as FraudIncidentRecord).referenceCode,
          requestId: `req-${Math.random().toString(16).slice(2, 10)}`,
          details: `Status -> ${newStatus}. Rationale: ${rationale}`,
        },
        ...auditStore,
      ];
    }

    return delay(updated);
  },

  async getAnalytics(): Promise<AnalyticsSnapshot> {
    return delay({ ...DEV_ANALYTICS_FIXTURE });
  },

  async getMerchants(): Promise<ManagedMerchantRecord[]> {
    return delay([...merchantsStore]);
  },

  async toggleMerchantStatus(
    merchantId: string,
    actorName: string,
  ): Promise<ManagedMerchantRecord[]> {
    merchantsStore = merchantsStore.map((m) => {
      if (m.id !== merchantId) return m;
      const nextStatus = m.status === 'active' ? 'suspended' : 'active';
      auditStore = [
        {
          id: `aud-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actorName,
          actorRole: 'admin',
          action: nextStatus === 'suspended' ? 'merchant.suspended' : 'merchant.reactivated',
          resourceType: 'merchants',
          resourceId: m.id,
          requestId: `req-${Math.random().toString(16).slice(2, 10)}`,
          details: `${m.businessName} status changed to ${nextStatus}.`,
        },
        ...auditStore,
      ];
      return { ...m, status: nextStatus };
    });
    return delay([...merchantsStore]);
  },

  async getAlerts(): Promise<CommunityAlertRecord[]> {
    return delay([...alertsStore]);
  },

  async publishAlert(alertId: string, actorName: string): Promise<CommunityAlertRecord[]> {
    alertsStore = alertsStore.map((a) =>
      a.id === alertId
        ? {
            ...a,
            status: 'published',
            publishedAt: 'Just now',
            deliveryRate: 'Queued (FCM Dev Fixture)',
          }
        : a,
    );
    auditStore = [
      {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorName,
        actorRole: 'admin',
        action: 'alert.published',
        resourceType: 'community_alerts',
        resourceId: alertId,
        requestId: `req-${Math.random().toString(16).slice(2, 10)}`,
        details: `Published community alert ${alertId}.`,
      },
      ...auditStore,
    ];
    return delay([...alertsStore]);
  },

  async retractAlert(alertId: string, actorName: string): Promise<CommunityAlertRecord[]> {
    alertsStore = alertsStore.map((a) => (a.id === alertId ? { ...a, status: 'retracted' } : a));
    auditStore = [
      {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorName,
        actorRole: 'admin',
        action: 'alert.retracted',
        resourceType: 'community_alerts',
        resourceId: alertId,
        requestId: `req-${Math.random().toString(16).slice(2, 10)}`,
        details: `Retracted community alert ${alertId}.`,
      },
      ...auditStore,
    ];
    return delay([...alertsStore]);
  },

  async getAuditLogs(): Promise<AuditLogRecord[]> {
    return delay([...auditStore]);
  },
};
