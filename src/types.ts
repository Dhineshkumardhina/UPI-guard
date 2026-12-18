export type Language = 'en' | 'ta';

export type AppPortal = 'landing' | 'merchant' | 'mobile' | 'admin';

export type MerchantPage =
  | 'dashboard'
  | 'report'
  | 'alerts'
  | 'map'
  | 'history'
  | 'community'
  | 'shop'
  | 'settings'
  | 'support';

export type AdminPage =
  | 'overview'
  | 'incidents'
  | 'review'
  | 'analytics'
  | 'trust'
  | 'merchants'
  | 'alerts'
  | 'audit'
  | 'settings';

export type IncidentType =
  | 'fake_screenshot'
  | 'not_received'
  | 'suspicious_behaviour'
  | 'fake_confirmation'
  | 'other_suspicious';

export type VerificationStatus =
  | 'verified'
  | 'under_review'
  | 'elevated_risk'
  | 'low_confidence'
  | 'unsubstantiated'
  | 'flagged';

export interface EvidenceAiAnalysis {
  suggestedIncidentType: IncidentType;
  suggestedTechnique: string;
  confidenceLevel: 'Low' | 'Medium' | 'High';
  tamperingCues: string[];
  tamperingCuesTa: string[];
  sensitiveDataDetected: boolean;
  sensitiveDataWarning: string;
  sensitiveDataWarningTa: string;
  summary: string;
  summaryTa: string;
  model: string;
  analyzedAt: string;
}

export interface FraudIncident {
  id: string;
  type: IncidentType;
  scamTechnique: string;
  title: string;
  zone: string;
  cityArea: string;
  distanceLabel: string;
  distanceKm: number;
  timeAgoLabel: string;
  createdAt: string;
  date: string;
  time: string;
  amount: string;
  description: string;
  merchantRef: string;
  reportsCount: number;
  confidenceScore: number;
  confidenceLabel: 'High' | 'Medium' | 'Low';
  status: VerificationStatus;
  reportedByShop: boolean;
  corroboratedByShop?: boolean;
  evidenceName?: string;
  evidenceDataUrl?: string;
  evidenceStatus: 'Attached' | 'Pending Request' | 'None';
  aiEvidenceAnalysis?: EvidenceAiAnalysis;
  duplicateCheck: 'No Duplicates Found' | 'Cluster Match (2+)' | 'Flagged Duplicate';
  advisoryNotes: string[];
  reviewHistory: { timestamp: string; actor: string; note: string }[];
  mapX: number;
  mapY: number;
  ageHours: number;
  queuedOffline?: boolean;
}

export interface NewIncidentPayload {
  type: IncidentType;
  scamTechnique?: string;
  date: string;
  time: string;
  amount: string;
  description: string;
  zone: string;
  evidenceName?: string;
  evidenceDataUrl?: string;
  aiEvidenceAnalysis?: EvidenceAiAnalysis;
}

export interface QueuedOfflineReport {
  queueId: string;
  queuedAt: string;
  payload: NewIncidentPayload;
}

export interface ReportDraftPrefill {
  type?: IncidentType;
  scamTechnique?: string;
  amount?: string;
  description?: string;
  evidenceName?: string;
  evidenceDataUrl?: string;
  aiEvidenceAnalysis?: EvidenceAiAnalysis;
}

export type SirenPattern = 'urgent_siren' | 'counter_chime' | 'pulse_beacon';

export interface MerchantProfile {
  fullName: string;
  shopName: string;
  ownerName: string;
  initials: string;
  address: string;
  zone: string;
  city: string;
  state: string;
  pinCode: string;
  category: string;
  phone: string;
  alertRadiusKm: 1 | 2 | 5;
  soundboxEnabled: boolean;
  voiceAlertsEnabled?: boolean;
  sirenPattern?: SirenPattern;
  smsAlertsEnabled: boolean;
  shareAnonymousZone: boolean;
}

export type MerchantVerificationBadge =
  | 'sentinel_gold'
  | 'verified_guardian'
  | 'fast_responder'
  | 'community_member';

export interface RegisteredMerchant {
  id: string;
  shopName: string;
  ownerName: string;
  category: string;
  zone: string;
  phone: string;
  joinedDate: string;
  reportsSubmitted: number;
  verifiedReportsCount?: number;
  falseFlaggedCount?: number;
  corroborationsCount?: number;
  avgResponseMinutes?: number;
  trustScore?: number;
  verificationBadge?: MerchantVerificationBadge;
  rewardPoints?: number;
  trustStanding: 'Trusted' | 'Standard' | 'New';
  accountStatus: 'Active' | 'Suspended';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  targetId: string;
  details: string;
}

export interface PredictiveAlertDraft {
  id: string;
  title: string;
  zone: string;
  radiusKm: number;
  category: string;
  windowLabel: string;
  summary: string;
  deliveryRate: string;
  status: 'pending' | 'published' | 'dismissed';
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}
