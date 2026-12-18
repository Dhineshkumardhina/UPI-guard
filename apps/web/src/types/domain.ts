export type Language = 'en' | 'ta';

export type MerchantRole = 'merchant_owner' | 'merchant_staff';
export type AdminRole = 'reviewer' | 'admin';

export type IncidentStatus =
  | 'submitted'
  | 'analyzing'
  | 'under_review'
  | 'verified'
  | 'elevated_risk'
  | 'low_confidence'
  | 'unsubstantiated'
  | 'flagged'
  | 'archived';

export type IncidentCategoryCode =
  | 'fake_screenshot'
  | 'not_received'
  | 'suspicious_behaviour'
  | 'fake_confirmation'
  | 'qr_swap';

export type ConfidenceBand = 'low' | 'medium' | 'high';
export type AlertSeverity = 'advisory' | 'elevated' | 'severe';
export type AlertStatus = 'draft' | 'published' | 'expired' | 'retracted';
export type TrustStanding = 'new' | 'standard' | 'trusted' | 'restricted';
export type AccountStatus = 'active' | 'pending_verification' | 'suspended';

export interface MerchantSession {
  userId: string;
  merchantId: string;
  role: MerchantRole;
  fullName: string;
  shopName: string;
  initials: string;
  zone: string;
  city: string;
  state: string;
  pinCode: string;
  category: string;
  phone: string;
  alertRadiusKm: 1 | 2 | 5;
  shareAnonymousZone: boolean;
  audioAlertsEnabled: boolean;
  smsAlertsEnabled: boolean;
  language: Language;
  trustStanding: TrustStanding;
  trustScore: number;
}

export interface AdminSession {
  userId: string;
  role: AdminRole;
  fullName: string;
  email: string;
  initials: string;
  mfaVerified: boolean;
}

export interface IncidentAnalysisSummary {
  engineVersion: string;
  modelName: string;
  suggestedTechnique: string;
  advisoryConfidence: ConfidenceBand;
  tamperingCues: string[];
  sensitiveDataDetected: boolean;
  sensitiveDataWarning: string;
  summary: string;
}

export interface FraudIncidentRecord {
  id: string;
  referenceCode: string;
  categoryCode: IncidentCategoryCode;
  categoryLabel: string;
  scamTechnique: string;
  occurredAt: string;
  timeAgo: string;
  zone: string;
  city: string;
  distanceMeters: number;
  amountPaise: number | null;
  utrMasked: string | null;
  description: string;
  status: IncidentStatus;
  confidenceScore: number;
  confidenceBand: ConfidenceBand;
  corroborationCount: number;
  reportedByCurrentMerchant: boolean;
  merchantRef: string;
  evidenceStatus: 'clean' | 'quarantined_pii' | 'none';
  evidenceFileName?: string;
  clusterId?: string;
  mapCoords: { x: number; y: number };
  analysis?: IncidentAnalysisSummary;
}

export interface ZoneCluster {
  id: string;
  zoneName: string;
  zoneCode: string;
  primaryCategory: string;
  incidentCount: number;
  distinctMerchants: number;
  distanceLabel: string;
  radiusMeters: number;
  velocityScore: number;
  windowLabel: string;
  status: 'verified' | 'under_review' | 'low_confidence';
  mapCoords: { x: number; y: number; r: number };
}

export interface CommunityAlertRecord {
  id: string;
  clusterId?: string;
  title: string;
  body: string;
  zone: string;
  distanceLabel: string;
  radiusMeters: 1000 | 2000 | 5000;
  severity: AlertSeverity;
  status: AlertStatus;
  corroboratingReports: number;
  publishedAt: string;
  expiresAt: string;
  deliveryRate?: string;
}

export interface CommunityUpdate {
  id: string;
  authorLabel: string;
  zone: string;
  postedAt: string;
  topic: 'scam_pattern' | 'safety_tip' | 'zone_advisory';
  title: string;
  body: string;
  helpfulCount: number;
}

export interface ManagedMerchantRecord {
  id: string;
  businessName: string;
  ownerName: string;
  category: string;
  zone: string;
  city: string;
  phoneMasked: string;
  joinedDate: string;
  reportsSubmitted: number;
  verifiedReports: number;
  flaggedReports: number;
  trustScore: number;
  trustStanding: TrustStanding;
  status: AccountStatus;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: AdminRole | 'system';
  action: string;
  resourceType: string;
  resourceId: string;
  requestId: string;
  details: string;
}

export interface AnalyticsSnapshot {
  periodLabel: string;
  totalIncidents: number;
  verifiedRatePct: number;
  medianReviewMinutes: number;
  activeClusters: number;
  techniqueBreakdown: { label: string; count: number; percentage: number }[];
  districtBreakdown: { district: string; zone: string; count: number; risk: 'high' | 'medium' | 'low' }[];
}

export interface NewIncidentInput {
  categoryCode: IncidentCategoryCode;
  scamTechnique: string;
  date: string;
  time: string;
  amountInr: string;
  utrReference: string;
  description: string;
  zone: string;
  evidenceFileName?: string;
}
