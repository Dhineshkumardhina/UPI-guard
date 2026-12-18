import { apiRequest } from '@/api/client';
import type {
  AnalyticsSnapshot,
  AuditLogRecord,
  CommunityAlertRecord,
  CommunityUpdate,
  FraudIncidentRecord,
  IncidentCategoryCode,
  IncidentStatus,
  ManagedMerchantRecord,
  NewIncidentInput,
  ZoneCluster,
} from '@/types/domain';

interface ApiIncident {
  id: string;
  merchant_id: string;
  shop_id: string;
  category_code: string;
  scam_technique: string;
  occurred_at: string;
  amount_paise: number | null;
  utr_masked: string | null;
  description: string;
  zone_code: string;
  status: IncidentStatus;
  corroboration_count: number;
  created_at: string;
}

interface ApiAlert {
  id: string;
  category_code: string;
  title_en: string;
  body_en: string;
  severity: 'advisory' | 'elevated' | 'severe';
  status: 'draft' | 'published' | 'expired' | 'retracted';
  radius_meters: 1000 | 2000 | 5000;
  zone_code: string;
  published_at: string | null;
  expires_at: string;
}

interface ApiGeoFeatureCollection {
  type: 'FeatureCollection';
  features: {
    id: string;
    geometry: { type: 'Point'; coordinates: [number, number] };
    properties: {
      cluster_id: string;
      category_code: string;
      zone_code: string;
      radius_meters: number;
      incident_count: number;
      independent_merchant_count: number;
      velocity_score: number;
      status: string;
    };
  }[];
}

function mapIncident(api: ApiIncident, isOwn: boolean): FraudIncidentRecord {
  return {
    id: api.id,
    referenceCode: `UG-${api.id.slice(0, 8).toUpperCase()}`,
    categoryCode: (api.category_code as IncidentCategoryCode) || 'fake_screenshot',
    categoryLabel: api.category_code.replace(/_/g, ' '),
    scamTechnique: api.scam_technique,
    occurredAt: api.occurred_at,
    timeAgo: new Date(api.created_at).toLocaleString(),
    zone: api.zone_code,
    city: 'Chennai',
    distanceMeters: 450,
    amountPaise: api.amount_paise,
    utrMasked: api.utr_masked,
    description: api.description,
    status: api.status,
    confidenceScore: api.status === 'verified' ? 88 : 58,
    confidenceBand: api.status === 'verified' ? 'high' : 'medium',
    corroborationCount: api.corroboration_count,
    reportedByCurrentMerchant: isOwn,
    merchantRef: api.merchant_id.slice(0, 8),
    evidenceStatus: 'none',
    mapCoords: { x: 320, y: 190 },
  };
}

function mapAlert(a: ApiAlert): CommunityAlertRecord {
  return {
    id: a.id,
    title: a.title_en,
    body: a.body_en,
    zone: a.zone_code,
    distanceLabel: `${a.radius_meters / 1000} km zone`,
    radiusMeters: a.radius_meters,
    severity: a.severity,
    status: a.status,
    corroboratingReports: 1,
    publishedAt: a.published_at ? new Date(a.published_at).toLocaleString() : 'Pending approval',
    expiresAt: new Date(a.expires_at).toLocaleString(),
  };
}

function mapClusters(fc: ApiGeoFeatureCollection): ZoneCluster[] {
  return fc.features.map((f, idx) => ({
    id: f.properties.cluster_id,
    zoneName: f.properties.zone_code,
    zoneCode: f.properties.zone_code,
    primaryCategory: f.properties.category_code.replace(/_/g, ' '),
    incidentCount: f.properties.incident_count,
    distinctMerchants: f.properties.independent_merchant_count,
    distanceLabel: `${f.properties.radius_meters} m scope`,
    radiusMeters: f.properties.radius_meters,
    velocityScore: f.properties.velocity_score,
    windowLabel: 'Active window',
    status:
      f.properties.independent_merchant_count >= 3
        ? 'verified'
        : f.properties.independent_merchant_count >= 2
          ? 'under_review'
          : 'low_confidence',
    mapCoords: { x: 220 + ((idx * 130) % 280), y: 150 + ((idx * 65) % 130), r: 44 },
  }));
}

export const merchantRepository = {
  async getDashboardData(): Promise<{
    incidents: FraudIncidentRecord[];
    alerts: CommunityAlertRecord[];
    clusters: ZoneCluster[];
  }> {
    const [incidents, alerts, clustersFc] = await Promise.all([
      apiRequest<ApiIncident[]>('/incidents', { scope: 'merchant' }),
      apiRequest<ApiAlert[]>('/alerts/nearby?latitude=13.0418&longitude=80.2341', {
        scope: 'merchant',
      }),
      apiRequest<ApiGeoFeatureCollection>('/geo/clusters?latitude=13.0418&longitude=80.2341', {
        scope: 'merchant',
      }),
    ]);
    return {
      incidents: incidents.map((i) => mapIncident(i, true)),
      alerts: alerts.map(mapAlert),
      clusters: mapClusters(clustersFc),
    };
  },

  async getNearbyAlerts(): Promise<CommunityAlertRecord[]> {
    const alerts = await apiRequest<ApiAlert[]>(
      '/alerts/nearby?latitude=13.0418&longitude=80.2341',
      { scope: 'merchant' },
    );
    return alerts.map(mapAlert);
  },

  async getMapData(): Promise<{
    clusters: ZoneCluster[];
    incidents: FraudIncidentRecord[];
  }> {
    const [clustersFc, incidents] = await Promise.all([
      apiRequest<ApiGeoFeatureCollection>('/geo/clusters?latitude=13.0418&longitude=80.2341', {
        scope: 'merchant',
      }),
      apiRequest<ApiIncident[]>('/incidents', { scope: 'merchant' }),
    ]);
    return {
      clusters: mapClusters(clustersFc),
      incidents: incidents.map((i) => mapIncident(i, true)),
    };
  },

  async getMerchantIncidents(): Promise<FraudIncidentRecord[]> {
    const incidents = await apiRequest<ApiIncident[]>('/incidents', { scope: 'merchant' });
    return incidents.map((i) => mapIncident(i, true));
  },

  async getCommunityUpdates(): Promise<CommunityUpdate[]> {
    const alerts = await this.getNearbyAlerts();
    return alerts.map((a) => ({
      id: a.id,
      authorLabel: `Community Advisory · ${a.zone}`,
      zone: a.zone,
      postedAt: a.publishedAt,
      topic: 'zone_advisory',
      title: a.title,
      body: a.body,
      helpfulCount: a.corroboratingReports,
    }));
  },

  async markCommunityHelpful(updateId: string): Promise<CommunityUpdate[]> {
    void updateId;
    return this.getCommunityUpdates();
  },

  async submitIncident(input: NewIncidentInput): Promise<FraudIncidentRecord> {
    const shops = await apiRequest<{ id: string }[]>('/merchants/me/shops', { scope: 'merchant' });
    const shopId = shops[0]?.id;
    if (!shopId) {
      throw new Error('No shop found for your merchant profile.');
    }
    const amt = Number(input.amountInr.replace(/[^0-9.]/g, ''));
    const created = await apiRequest<ApiIncident>('/incidents', {
      method: 'POST',
      scope: 'merchant',
      idempotencyKey: crypto.randomUUID(),
      body: {
        shop_id: shopId,
        category_code: input.categoryCode,
        scam_technique: input.scamTechnique,
        occurred_at: `${input.date}T${input.time}:00Z`,
        amount_paise: Number.isFinite(amt) && amt > 0 ? Math.round(amt * 100) : null,
        utr_reference: input.utrReference.trim() || null,
        description: input.description.trim(),
        latitude: 13.0418,
        longitude: 80.2341,
        zone_code: input.zone.slice(0, 32),
      },
    });
    return mapIncident(created, true);
  },
};

export const adminRepository = {
  async getOverviewData(): Promise<{
    incidents: FraudIncidentRecord[];
    alerts: CommunityAlertRecord[];
    merchants: ManagedMerchantRecord[];
    clusters: ZoneCluster[];
  }> {
    const [incidents, alerts, merchants, clustersFc] = await Promise.all([
      this.getAllIncidents(),
      this.getAlerts(),
      this.getMerchants(),
      apiRequest<ApiGeoFeatureCollection>('/geo/clusters', { scope: 'admin' }),
    ]);
    return {
      incidents,
      alerts,
      merchants,
      clusters: mapClusters(clustersFc),
    };
  },

  async getAllIncidents(): Promise<FraudIncidentRecord[]> {
    const rows = await apiRequest<ApiIncident[]>('/admin/incidents', { scope: 'admin' });
    return rows.map((i) => mapIncident(i, false));
  },

  async getIncidentById(incidentId: string): Promise<FraudIncidentRecord | null> {
    try {
      const row = await apiRequest<ApiIncident>(`/incidents/${incidentId}`, { scope: 'admin' });
      return mapIncident(row, false);
    } catch {
      return null;
    }
  },

  async updateIncidentStatus(
    incidentId: string,
    newStatus: IncidentStatus,
    rationale: string,
    actorName: string,
  ): Promise<FraudIncidentRecord | null> {
    void actorName;
    const decisionMap: Record<string, string> = {
      verified: 'verify',
      elevated_risk: 'mark_elevated_risk',
      low_confidence: 'mark_low_confidence',
      unsubstantiated: 'mark_unsubstantiated',
      flagged: 'flag_abuse',
      under_review: 'request_evidence',
    };
    await apiRequest(`/admin/incidents/${incidentId}/reviews`, {
      method: 'POST',
      scope: 'admin',
      body: {
        decision: decisionMap[newStatus] ?? 'request_evidence',
        rationale,
      },
    });
    return this.getIncidentById(incidentId);
  },

  async getAnalytics(): Promise<AnalyticsSnapshot> {
    const overview = await apiRequest<{
      total_merchants: number;
      total_incidents: number;
      awaiting_review: number;
      verified_incidents: number;
      published_alerts: number;
    }>('/admin/analytics/overview', { scope: 'admin' });

    const verifiedRatePct =
      overview.total_incidents > 0
        ? Math.round((overview.verified_incidents / overview.total_incidents) * 1000) / 10
        : 0;

    return {
      periodLabel: 'Live PostgreSQL Telemetry',
      totalIncidents: overview.total_incidents,
      verifiedRatePct,
      medianReviewMinutes: 0,
      activeClusters: overview.published_alerts,
      techniqueBreakdown: [],
      districtBreakdown: [],
    };
  },

  async getMerchants(): Promise<ManagedMerchantRecord[]> {
    const rows = await apiRequest<
      {
        id: string;
        business_name: string;
        owner_name: string;
        business_category: string;
        trust_standing: ManagedMerchantRecord['trustStanding'];
        trust_score: number;
        verified_reports_count: number;
        false_reports_count: number;
        status: ManagedMerchantRecord['status'];
        created_at: string;
      }[]
    >('/admin/merchants', { scope: 'admin' });

    return rows.map((m) => ({
      id: m.id,
      businessName: m.business_name,
      ownerName: m.owner_name,
      category: m.business_category,
      zone: 'Registered Zone',
      city: 'India',
      phoneMasked: 'Verified OTP',
      joinedDate: m.created_at.slice(0, 10),
      reportsSubmitted: m.verified_reports_count + m.false_reports_count,
      verifiedReports: m.verified_reports_count,
      flaggedReports: m.false_reports_count,
      trustScore: m.trust_score,
      trustStanding: m.trust_standing,
      status: m.status,
    }));
  },

  async toggleMerchantStatus(
    merchantId: string,
    actorName: string,
  ): Promise<ManagedMerchantRecord[]> {
    void actorName;
    const list = await this.getMerchants();
    const target = list.find((m) => m.id === merchantId);
    const nextStatus = target?.status === 'active' ? 'suspended' : 'active';
    await apiRequest(`/admin/merchants/${merchantId}/status`, {
      method: 'PATCH',
      scope: 'admin',
      body: { status: nextStatus, rationale: `Status updated via Admin Console to ${nextStatus}.` },
    });
    return this.getMerchants();
  },

  async getAlerts(): Promise<CommunityAlertRecord[]> {
    const rows = await apiRequest<ApiAlert[]>('/alerts', { scope: 'admin' });
    return rows.map(mapAlert);
  },

  async publishAlert(alertId: string, actorName: string): Promise<CommunityAlertRecord[]> {
    void actorName;
    await apiRequest(`/alerts/${alertId}/publish`, { method: 'POST', scope: 'admin' });
    return this.getAlerts();
  },

  async retractAlert(alertId: string, actorName: string): Promise<CommunityAlertRecord[]> {
    void actorName;
    await apiRequest(`/alerts/${alertId}/retract`, { method: 'POST', scope: 'admin' });
    return this.getAlerts();
  },

  async getAuditLogs(): Promise<AuditLogRecord[]> {
    const rows = await apiRequest<
      {
        id: string;
        actor_role: string;
        action: string;
        resource_type: string;
        resource_id: string | null;
        request_id: string;
        extra_metadata: Record<string, unknown>;
        created_at: string;
      }[]
    >('/admin/audit-logs', { scope: 'admin' });

    return rows.map((r) => ({
      id: r.id,
      timestamp: r.created_at,
      actorName: r.actor_role.toUpperCase(),
      actorRole: r.actor_role === 'admin' || r.actor_role === 'reviewer' ? r.actor_role : 'system',
      action: r.action,
      resourceType: r.resource_type,
      resourceId: r.resource_id ?? '—',
      requestId: r.request_id,
      details: JSON.stringify(r.extra_metadata),
    }));
  },
};
