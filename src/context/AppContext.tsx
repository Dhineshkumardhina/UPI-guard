import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_MERCHANT_PROFILE,
  INITIAL_ALERT_DRAFTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_INCIDENTS,
  INITIAL_REGISTERED_MERCHANTS,
  ZONE_OPTIONS,
} from '../data/seed';
import {
  AdminPage,
  AppPortal,
  AuditLogEntry,
  EvidenceAiAnalysis,
  FraudIncident,
  IncidentType,
  Language,
  MerchantPage,
  MerchantProfile,
  NewIncidentPayload,
  PredictiveAlertDraft,
  QueuedOfflineReport,
  RegisteredMerchant,
  ReportDraftPrefill,
  ToastMessage,
  VerificationStatus,
} from '../types';
import { INCIDENT_TYPE_LABELS } from '../i18n';
import {
  buildAlertSpeechMessage,
  stopAudioAlerts,
  triggerSevereAudioAlert,
} from '../utils/audioAlerts';
import {
  ComputedMerchantTrust,
  computeMerchantTrust,
  getBadgeLabel,
  withComputedTrust,
} from '../utils/trustScore';
import { UTR_HISTORY_STORAGE_KEY } from '../utils/utrPreCheck';

// Shared NewIncidentPayload imported from ../types

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  portal: AppPortal;
  setPortal: (portal: AppPortal) => void;
  merchantPage: MerchantPage;
  setMerchantPage: (page: MerchantPage) => void;
  adminPage: AdminPage;
  setAdminPage: (page: AdminPage) => void;
  merchantProfile: MerchantProfile;
  updateMerchantProfile: (patch: Partial<MerchantProfile>) => void;
  registerMerchant: (data: {
    fullName?: string;
    shopName: string;
    ownerName: string;
    address?: string;
    zone: string;
    city?: string;
    state?: string;
    pinCode?: string;
    category: string;
    phone: string;
    preferredLanguage?: Language;
  }) => void;
  incidents: FraudIncident[];
  submitIncident: (payload: NewIncidentPayload) => FraudIncident;
  corroborateIncident: (incidentId: string) => void;
  updateIncidentStatus: (
    incidentId: string,
    status: VerificationStatus,
    note?: string
  ) => void;
  requestAdditionalEvidence: (incidentId: string) => void;
  attachIncidentAiAnalysis: (incidentId: string, analysis: EvidenceAiAnalysis) => void;
  logPolicePdfExport: (details: {
    documentRef: string;
    incidentIds: string[];
    stationName: string;
    preparedBy: string;
  }) => void;
  registeredMerchants: RegisteredMerchant[];
  toggleMerchantSuspension: (merchantId: string) => void;
  alertDrafts: PredictiveAlertDraft[];
  updateAlertDraftStatus: (
    draftId: string,
    status: 'published' | 'dismissed'
  ) => void;
  auditLogs: AuditLogEntry[];
  unreadNotifications: number;
  markNotificationsRead: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedIncidentId: string | null;
  setSelectedIncidentId: (id: string | null) => void;
  reviewIncidentId: string | null;
  setReviewIncidentId: (id: string | null) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  activeSevereAlert: FraudIncident | null;
  isSimulatedPushAlert: boolean;
  activeSpeechTranscript: string;
  isAudioPlaying: boolean;
  triggerAudioAlertForIncident: (incident: FraudIncident) => void;
  simulateNearbySevereIncident: () => void;
  testAudioAlert: () => void;
  stopActiveAudio: () => void;
  dismissSevereAlert: () => void;
  activeShopTrust: ComputedMerchantTrust;
  offlineReportQueue: QueuedOfflineReport[];
  isBrowserOnline: boolean;
  simulatedOffline: boolean;
  effectiveOnline: boolean;
  setSimulatedOffline: (val: boolean) => void;
  syncOfflineQueue: () => number;
  reportPrefill: ReportDraftPrefill | null;
  setReportPrefill: (prefill: ReportDraftPrefill | null) => void;
  startReportFromPreCheck: (prefill: ReportDraftPrefill, targetPortal?: 'merchant' | 'mobile') => void;
  resetDemoData: () => void;
}

const STORAGE_KEY = 'upi_guard_v2_state_v2';

const AppContext = createContext<AppContextValue | undefined>(undefined);

interface StoredState {
  language: Language;
  merchantProfile: MerchantProfile;
  incidents: FraudIncident[];
  registeredMerchants: RegisteredMerchant[];
  alertDrafts: PredictiveAlertDraft[];
  auditLogs: AuditLogEntry[];
  unreadNotifications: number;
  offlineReportQueue: QueuedOfflineReport[];
}

function loadStoredState(): Partial<StoredState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<StoredState>;
  } catch {
    return {};
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const initial = loadStoredState();

  const [language, setLanguage] = useState<Language>(initial.language ?? 'en');
  const [portal, setPortal] = useState<AppPortal>('landing');
  const [merchantPage, setMerchantPage] = useState<MerchantPage>('dashboard');
  const [adminPage, setAdminPage] = useState<AdminPage>('overview');

  const [merchantProfile, setMerchantProfile] = useState<MerchantProfile>(
    initial.merchantProfile ?? DEFAULT_MERCHANT_PROFILE
  );
  const [incidents, setIncidents] = useState<FraudIncident[]>(
    initial.incidents ?? INITIAL_INCIDENTS
  );
  const [registeredMerchants, setRegisteredMerchants] = useState<
    RegisteredMerchant[]
  >(() => (initial.registeredMerchants ?? INITIAL_REGISTERED_MERCHANTS).map(withComputedTrust));
  const [alertDrafts, setAlertDrafts] = useState<PredictiveAlertDraft[]>(
    initial.alertDrafts ?? INITIAL_ALERT_DRAFTS
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(
    initial.auditLogs ?? INITIAL_AUDIT_LOGS
  );
  const [unreadNotifications, setUnreadNotifications] = useState<number>(
    initial.unreadNotifications ?? 4
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    null
  );
  const [reviewIncidentId, setReviewIncidentId] = useState<string | null>(
    INITIAL_INCIDENTS[1].id
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [activeSevereAlert, setActiveSevereAlert] = useState<FraudIncident | null>(
    null
  );
  const [isSimulatedPushAlert, setIsSimulatedPushAlert] = useState<boolean>(false);
  const [activeSpeechTranscript, setActiveSpeechTranscript] = useState<string>('');
  const [isAudioPlaying, setIsAudioPlaying] = useState<boolean>(false);
  const [offlineReportQueue, setOfflineReportQueue] = useState<QueuedOfflineReport[]>(
    initial.offlineReportQueue ?? []
  );
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const [reportPrefill, setReportPrefill] = useState<ReportDraftPrefill | null>(null);

  const effectiveOnline = isBrowserOnline && !simulatedOffline;

  useEffect(() => {
    const handleOnline = () => setIsBrowserOnline(true);
    const handleOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    try {
      const payload: StoredState = {
        language,
        merchantProfile,
        incidents,
        registeredMerchants,
        alertDrafts,
        auditLogs,
        unreadNotifications,
        offlineReportQueue,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    language,
    merchantProfile,
    incidents,
    registeredMerchants,
    alertDrafts,
    auditLogs,
    unreadNotifications,
    offlineReportQueue,
  ]);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const pushToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const stopActiveAudio = () => {
    stopAudioAlerts();
    setIsAudioPlaying(false);
  };

  const dismissSevereAlert = () => {
    stopActiveAudio();
    setActiveSevereAlert(null);
    setIsSimulatedPushAlert(false);
    setActiveSpeechTranscript('');
  };

  const triggerAudioAlertForIncident = (
    incident: FraudIncident,
    isSimulation = false
  ) => {
    const soundboxOn = merchantProfile.soundboxEnabled;
    const voiceOn = merchantProfile.voiceAlertsEnabled ?? true;
    const sirenPattern = merchantProfile.sirenPattern ?? 'urgent_siren';

    setIsSimulatedPushAlert(isSimulation);
    setActiveSevereAlert(incident);
    const speechText = buildAlertSpeechMessage(incident, language);
    setActiveSpeechTranscript(speechText);

    if (soundboxOn || voiceOn) {
      setIsAudioPlaying(true);
      triggerSevereAudioAlert({
        incident,
        language,
        soundboxEnabled: soundboxOn,
        voiceEnabled: voiceOn,
        sirenPattern,
        onAudioComplete: () => setIsAudioPlaying(false),
      });
    } else {
      setIsAudioPlaying(false);
    }
  };

  const isSevereNearbyIncident = (inc: FraudIncident) =>
    inc.distanceKm <= merchantProfile.alertRadiusKm &&
    (inc.type === 'fake_screenshot' ||
      inc.type === 'fake_confirmation' ||
      inc.status === 'verified' ||
      inc.status === 'elevated_risk');

  const updateMerchantProfile = (patch: Partial<MerchantProfile>) => {
    setMerchantProfile((prev) => ({ ...prev, ...patch }));
  };

  const registerMerchant = (data: {
    fullName?: string;
    shopName: string;
    ownerName: string;
    address?: string;
    zone: string;
    city?: string;
    state?: string;
    pinCode?: string;
    category: string;
    phone: string;
    preferredLanguage?: Language;
  }) => {
    const words = data.shopName.trim().split(/\s+/);
    const initials =
      words.length >= 2
        ? `${words[0][0]}${words[1][0]}`.toUpperCase()
        : data.shopName.slice(0, 2).toUpperCase();

    if (data.preferredLanguage) {
      setLanguage(data.preferredLanguage);
    }

    setMerchantProfile((prev) => ({
      ...prev,
      fullName: data.fullName?.trim() || data.ownerName.trim() || prev.fullName,
      shopName: data.shopName.trim(),
      ownerName: data.ownerName.trim() || 'Merchant',
      initials: initials || 'UG',
      address: data.address?.trim() || prev.address,
      zone: data.zone,
      city: data.city?.trim() || prev.city,
      state: data.state?.trim() || prev.state,
      pinCode: data.pinCode?.trim() || prev.pinCode,
      category: data.category,
      phone: data.phone,
    }));

    const newMerchant: RegisteredMerchant = withComputedTrust({
      id: `M-${1045 + registeredMerchants.length}`,
      shopName: data.shopName.trim(),
      ownerName: data.ownerName.trim() || 'Merchant',
      category: data.category,
      zone: `${data.zone}, ${data.city || 'Chennai'}`,
      phone: data.phone,
      joinedDate: '2026-12-17',
      reportsSubmitted: 0,
      verifiedReportsCount: 0,
      falseFlaggedCount: 0,
      corroborationsCount: 0,
      avgResponseMinutes: 14,
      trustStanding: 'New',
      accountStatus: 'Active',
    });

    setRegisteredMerchants((prev) => [newMerchant, ...prev]);
    setAuditLogs((prev) => [
      {
        id: `AUD-${704 + prev.length}`,
        timestamp: '2026-12-17 19:08',
        actor: 'Self-Registration',
        action: 'Merchant Onboarded',
        targetId: newMerchant.id,
        details: `${newMerchant.shopName} registered in ${newMerchant.zone}.`,
      },
      ...prev,
    ]);
    pushToast({
      title: 'Shop registered successfully',
      description: `${newMerchant.shopName} is now connected to ${data.zone} alerts.`,
      variant: 'success',
    });
    setPortal('merchant');
    setMerchantPage('dashboard');
  };

  const buildIncidentFromPayload = (
    payload: NewIncidentPayload,
    indexOffset = 0
  ): FraudIncident => {
    const zoneMeta =
      ZONE_OPTIONS.find((z) => z.name === payload.zone) ?? ZONE_OPTIONS[0];
    const nextNum = 4820 + incidents.length + indexOffset;
    const id = `UG-2026-${nextNum}`;
    const typeLabel = INCIDENT_TYPE_LABELS[payload.type].en;

    const jitterX = (((incidents.length + indexOffset) * 19) % 40) - 20;
    const jitterY = (((incidents.length + indexOffset) * 23) % 40) - 20;

    return {
      id,
      type: payload.type,
      scamTechnique: payload.scamTechnique || 'Edited UPI Success Screen',
      title: typeLabel,
      zone: zoneMeta.name,
      cityArea: zoneMeta.cityArea,
      distanceLabel: zoneMeta.distanceLabel,
      distanceKm: zoneMeta.distanceKm,
      timeAgoLabel: 'Just now',
      createdAt: `${payload.date}T${payload.time}:00`,
      date: payload.date,
      time: payload.time,
      amount: payload.amount.trim() || 'Not specified',
      description: payload.description.trim(),
      merchantRef: 'MRC-TN-1041',
      reportsCount: 1,
      confidenceScore: 54,
      confidenceLabel: 'Medium',
      status: 'under_review',
      reportedByShop: true,
      corroboratedByShop: true,
      evidenceName: payload.evidenceName,
      evidenceDataUrl: payload.evidenceDataUrl,
      evidenceStatus: payload.evidenceName || payload.evidenceDataUrl ? 'Attached' : 'None',
      aiEvidenceAnalysis: payload.aiEvidenceAnalysis,
      duplicateCheck: 'No Duplicates Found',
      advisoryNotes: [
        `Submitted by ${merchantProfile.shopName}`,
        ...(payload.aiEvidenceAnalysis
          ? [
              `AI Evidence Inspection (${payload.aiEvidenceAnalysis.confidenceLevel}): ${payload.aiEvidenceAnalysis.summary}`,
            ]
          : []),
        'Queued for Trust Engine duplicate check & human review',
      ],
      reviewHistory: [
        {
          timestamp: `${payload.date} ${payload.time}`,
          actor: 'System Intake',
          note: payload.aiEvidenceAnalysis
            ? 'Incident report and AI screenshot triage cues submitted for review.'
            : 'Incident report submitted for review.',
        },
      ],
      mapX: Math.min(580, Math.max(60, zoneMeta.mapX + jitterX)),
      mapY: Math.min(330, Math.max(50, zoneMeta.mapY + jitterY)),
      ageHours: 0.05,
    };
  };

  const syncOfflineQueue = (): number => {
    if (offlineReportQueue.length === 0) return 0;
    const queuedItems = [...offlineReportQueue];
    const createdIncidents = queuedItems.map((item, idx) =>
      buildIncidentFromPayload(item.payload, idx)
    );

    setIncidents((prev) => [...createdIncidents.reverse(), ...prev]);
    setRegisteredMerchants((prev) =>
      prev.map((m) => {
        if (m.shopName !== merchantProfile.shopName && m.id !== 'M-1041') return m;
        return withComputedTrust({
          ...m,
          reportsSubmitted: m.reportsSubmitted + createdIncidents.length,
        });
      })
    );
    setAuditLogs((prev) => [
      ...createdIncidents.map((inc, idx) => ({
        id: `AUD-${704 + prev.length + idx}`,
        timestamp: `${inc.date} ${inc.time}`,
        actor: merchantProfile.shopName,
        action: 'Synced Offline Report',
        targetId: inc.id,
        details: `Synced queued offline report (${inc.title}) in ${inc.zone}.`,
      })),
      ...prev,
    ]);
    setOfflineReportQueue([]);

    pushToast({
      title:
        language === 'ta'
          ? `${createdIncidents.length} ஆஃப்லைன் புகார்(கள்) ஒத்திசைக்கப்பட்டன`
          : `Synced ${createdIncidents.length} offline report(s)`,
      description:
        language === 'ta'
          ? 'அனைத்து வரிசைப் புகார்களும் மதிப்பாய்விற்கு அனுப்பப்பட்டன.'
          : 'Queued incident reports have been uploaded for review.',
      variant: 'success',
    });

    const latestSevere = createdIncidents.find((inc) => isSevereNearbyIncident(inc));
    if (latestSevere) {
      triggerAudioAlertForIncident(latestSevere);
    }

    return createdIncidents.length;
  };

  useEffect(() => {
    if (effectiveOnline && offlineReportQueue.length > 0) {
      const timer = setTimeout(() => {
        syncOfflineQueue();
      }, 450);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [effectiveOnline, offlineReportQueue.length]);

  const submitIncident = (payload: NewIncidentPayload): FraudIncident => {
    if (!effectiveOnline) {
      const queueId = `OFF-${String(offlineReportQueue.length + 1).padStart(3, '0')}`;
      const queuedEntry: QueuedOfflineReport = {
        queueId,
        queuedAt: new Date().toISOString().slice(0, 19),
        payload,
      };
      setOfflineReportQueue((prev) => [...prev, queuedEntry]);
      setAuditLogs((prev) => [
        {
          id: `AUD-${704 + prev.length}`,
          timestamp: `${payload.date} ${payload.time}`,
          actor: merchantProfile.shopName,
          action: 'Queued Offline Report',
          targetId: queueId,
          details: `Saved ${INCIDENT_TYPE_LABELS[payload.type].en} locally while offline.`,
        },
        ...prev,
      ]);
      pushToast({
        title:
          language === 'ta'
            ? 'ஆஃப்லைனில் சேமிக்கப்பட்டது — தானியங்கி ஒத்திசைவு'
            : 'Saved offline — queued for auto-sync',
        description:
          language === 'ta'
            ? `${queueId} இணையம் கிடைத்தவுடன் தானாக அனுப்பப்படும்.`
            : `${queueId} will submit automatically when connection returns.`,
        variant: 'warning',
      });

      const preview = buildIncidentFromPayload(payload, offlineReportQueue.length);
      return {
        ...preview,
        id: queueId,
        queuedOffline: true,
      };
    }

    const newIncident = buildIncidentFromPayload(payload);

    setIncidents((prev) => [newIncident, ...prev]);
    setRegisteredMerchants((prev) =>
      prev.map((m) => {
        if (m.shopName !== merchantProfile.shopName && m.id !== 'M-1041') return m;
        const prevAvg = m.avgResponseMinutes ?? 10;
        const nextAvg = Math.max(2, Math.round((prevAvg * 2 + 4) / 3));
        return withComputedTrust({
          ...m,
          reportsSubmitted: m.reportsSubmitted + 1,
          avgResponseMinutes: nextAvg,
        });
      })
    );
    setAuditLogs((prev) => [
      {
        id: `AUD-${704 + prev.length}`,
        timestamp: `${payload.date} ${payload.time}`,
        actor: merchantProfile.shopName,
        action: 'Report Submitted',
        targetId: newIncident.id,
        details: `${newIncident.title} reported in ${newIncident.zone}.`,
      },
      ...prev,
    ]);
    pushToast({
      title:
        language === 'ta'
          ? 'புகார் மதிப்பாய்விற்காக சமர்ப்பிக்கப்பட்டது'
          : 'Incident submitted for review',
      description: `${newIncident.id} queued in ${newIncident.zone}.`,
      variant: 'success',
    });

    if (isSevereNearbyIncident(newIncident)) {
      triggerAudioAlertForIncident(newIncident);
    }

    return newIncident;
  };

  const startReportFromPreCheck = (
    prefill: ReportDraftPrefill,
    targetPortal: 'merchant' | 'mobile' = 'merchant'
  ) => {
    setReportPrefill(prefill);
    if (targetPortal === 'merchant') {
      setPortal('merchant');
      setMerchantPage('report');
    }
  };

  const corroborateIncident = (incidentId: string) => {
    const already = incidents.find((i) => i.id === incidentId)?.corroboratedByShop;
    if (already) return;

    setIncidents((prev) =>
      prev.map((inc) => {
        if (inc.id !== incidentId || inc.corroboratedByShop) return inc;
        const updatedCount = inc.reportsCount + 1;
        const nextScore = Math.min(96, inc.confidenceScore + 14);
        return {
          ...inc,
          reportsCount: updatedCount,
          corroboratedByShop: true,
          confidenceScore: nextScore,
          confidenceLabel: updatedCount >= 3 ? 'High' : 'Medium',
          advisoryNotes: [
            ...inc.advisoryNotes,
            `Corroborated by ${merchantProfile.shopName}`,
          ],
          reviewHistory: [
            ...inc.reviewHistory,
            {
              timestamp: '2026-12-17 19:12',
              actor: merchantProfile.shopName,
              note: 'Merchant added independent supporting report.',
            },
          ],
        };
      })
    );

    const activeMerchant =
      registeredMerchants.find(
        (m) => m.shopName === merchantProfile.shopName || m.id === 'M-1041'
      ) ?? registeredMerchants[0];
    let badgeUpgradedTo: string | null = null;

    if (activeMerchant) {
      const prevBadge = computeMerchantTrust(activeMerchant).badge;
      const updated = withComputedTrust({
        ...activeMerchant,
        corroborationsCount: (activeMerchant.corroborationsCount ?? 0) + 1,
        avgResponseMinutes: Math.max(
          2,
          Math.round(((activeMerchant.avgResponseMinutes ?? 8) * 2 + 3) / 3)
        ),
      });
      if (updated.verificationBadge && updated.verificationBadge !== prevBadge) {
        badgeUpgradedTo = getBadgeLabel(updated.verificationBadge, language);
      }
      setRegisteredMerchants((prev) =>
        prev.map((m) => (m.id === activeMerchant.id ? updated : m))
      );
    }

    pushToast({
      title: badgeUpgradedTo
        ? language === 'ta'
          ? `புதிய நம்பிக்கை பதக்கம்: ${badgeUpgradedTo}`
          : `Badge Unlocked: ${badgeUpgradedTo}`
        : language === 'ta'
          ? 'உறுதிப்படுத்தல் பதிவு செய்யப்பட்டது (+Trust Score)'
          : 'Supporting report recorded (+Trust Score)',
      description:
        language === 'ta'
          ? 'விரைவான ஒத்துழைப்பு உங்கள் நம்பிக்கை மதிப்பெண்ணை உயர்த்தியது.'
          : 'Quick corroboration boosted your community trust score.',
      variant: badgeUpgradedTo ? 'success' : 'info',
    });
  };

  const updateIncidentStatus = (
    incidentId: string,
    status: VerificationStatus,
    note?: string
  ) => {
    setIncidents((prev) =>
      prev.map((inc) => {
        if (inc.id !== incidentId) return inc;
        const logNote = note ?? `Status changed to ${status.replace('_', ' ')}.`;
        return {
          ...inc,
          status,
          advisoryNotes: note ? [...inc.advisoryNotes, note] : inc.advisoryNotes,
          reviewHistory: [
            ...inc.reviewHistory,
            {
              timestamp: '2026-12-17 19:12',
              actor: 'A. Kavitha (Reviewer)',
              note: logNote,
            },
          ],
        };
      })
    );

    const actionLabel =
      status === 'verified'
        ? 'Verified Incident'
        : status === 'flagged'
          ? 'Rejected Malicious Report'
          : status === 'unsubstantiated'
            ? 'Marked Unsubstantiated'
            : status === 'elevated_risk'
              ? 'Elevated Community Risk'
              : 'Marked Under Review';

    setAuditLogs((prev) => [
      {
        id: `AUD-${704 + prev.length}`,
        timestamp: '2026-12-17 19:12',
        actor: 'A. Kavitha (Reviewer)',
        action: actionLabel,
        targetId: incidentId,
        details: note ?? `Status updated to ${status.replace('_', ' ')}.`,
      },
      ...prev,
    ]);
    pushToast({
      title: actionLabel,
      description: `Incident ${incidentId} updated and logged in audit trail.`,
      variant: status === 'flagged' ? 'warning' : 'success',
    });

    const targetIncident = incidents.find((i) => i.id === incidentId);
    if (
      targetIncident &&
      (status === 'verified' ||
        status === 'flagged' ||
        status === 'unsubstantiated')
    ) {
      const refSuffix = targetIncident.merchantRef.split('-').pop();
      setRegisteredMerchants((prev) =>
        prev.map((m) => {
          const matchesRef =
            (refSuffix && m.id.endsWith(refSuffix)) ||
            (targetIncident.reportedByShop &&
              (m.shopName === merchantProfile.shopName || m.id === 'M-1041'));
          if (!matchesRef) return m;

          const nextVerified =
            status === 'verified'
              ? (m.verifiedReportsCount ?? 0) + 1
              : m.verifiedReportsCount ?? 0;
          const nextFlagged =
            status === 'flagged' || status === 'unsubstantiated'
              ? (m.falseFlaggedCount ?? 0) + 1
              : m.falseFlaggedCount ?? 0;

          return withComputedTrust({
            ...m,
            verifiedReportsCount: nextVerified,
            falseFlaggedCount: nextFlagged,
          });
        })
      );
    }

    if (status === 'verified' || status === 'elevated_risk') {
      if (targetIncident && targetIncident.distanceKm <= merchantProfile.alertRadiusKm) {
        triggerAudioAlertForIncident({ ...targetIncident, status });
      }
    }
  };

  const requestAdditionalEvidence = (incidentId: string) => {
    setIncidents((prev) =>
      prev.map((inc) =>
        inc.id === incidentId
          ? {
              ...inc,
              evidenceStatus: 'Pending Request',
              reviewHistory: [
                ...inc.reviewHistory,
                {
                  timestamp: '2026-12-17 19:12',
                  actor: 'A. Kavitha (Reviewer)',
                  note: 'Requested additional non-sensitive evidence from reporting merchant.',
                },
              ],
            }
          : inc
      )
    );
    setAuditLogs((prev) => [
      {
        id: `AUD-${704 + prev.length}`,
        timestamp: '2026-12-17 19:12',
        actor: 'A. Kavitha (Reviewer)',
        action: 'Requested Evidence',
        targetId: incidentId,
        details: 'Sent prompt for cropped receipt or bank statement screenshot.',
      },
      ...prev,
    ]);
    pushToast({
      title: 'Evidence request sent',
      description: `Merchant notified for ${incidentId}.`,
      variant: 'info',
    });
  };

  const attachIncidentAiAnalysis = (
    incidentId: string,
    analysis: EvidenceAiAnalysis
  ) => {
    setIncidents((prev) =>
      prev.map((inc) =>
        inc.id === incidentId
          ? {
              ...inc,
              aiEvidenceAnalysis: analysis,
              advisoryNotes: [
                ...inc.advisoryNotes.filter((n) => !n.startsWith('AI Evidence Inspection')),
                `AI Evidence Inspection (${analysis.confidenceLevel}): ${analysis.summary}`,
              ],
              reviewHistory: [
                ...inc.reviewHistory,
                {
                  timestamp: '2026-12-17 19:22',
                  actor: 'Gemini AI Evidence Check (Advisory)',
                  note: `Flagged technique "${analysis.suggestedTechnique}" (${analysis.confidenceLevel} advisory signal).`,
                },
              ],
            }
          : inc
      )
    );
    setAuditLogs((prev) => [
      {
        id: `AUD-${704 + prev.length}`,
        timestamp: '2026-12-17 19:22',
        actor: 'A. Kavitha (Reviewer)',
        action: 'AI Evidence Inspection',
        targetId: incidentId,
        details: `Ran advisory AI screenshot check (${analysis.suggestedTechnique}).`,
      },
      ...prev,
    ]);
    pushToast({
      title: 'AI evidence check complete',
      description: `Advisory cues attached to ${incidentId}.`,
      variant: 'info',
    });
  };

  const toggleMerchantSuspension = (merchantId: string) => {
    const target = registeredMerchants.find((m) => m.id === merchantId);
    if (!target) return;
    const nextState: 'Active' | 'Suspended' =
      target.accountStatus === 'Active' ? 'Suspended' : 'Active';

    setRegisteredMerchants((prev) =>
      prev.map((m) =>
        m.id === merchantId ? { ...m, accountStatus: nextState } : m
      )
    );
    setAuditLogs((prev) => [
      {
        id: `AUD-${704 + prev.length}`,
        timestamp: '2026-12-17 19:13',
        actor: 'A. Kavitha (Reviewer)',
        action:
          nextState === 'Suspended' ? 'Suspended Merchant' : 'Reactivated Merchant',
        targetId: merchantId,
        details: `${target.shopName} account status changed to ${nextState}.`,
      },
      ...prev,
    ]);
    pushToast({
      title: `Account ${nextState}`,
      description: `${target.shopName} (${merchantId}) updated.`,
      variant: nextState === 'Suspended' ? 'warning' : 'success',
    });
  };

  const updateAlertDraftStatus = (
    draftId: string,
    status: 'published' | 'dismissed'
  ) => {
    setAlertDrafts((prev) =>
      prev.map((d) =>
        d.id === draftId
          ? {
              ...d,
              status,
              deliveryRate:
                status === 'published'
                  ? 'Delivered to 340 nearby shops'
                  : 'Dismissed by reviewer',
            }
          : d
      )
    );
    setAuditLogs((prev) => [
      {
        id: `AUD-${704 + prev.length}`,
        timestamp: '2026-12-17 19:09',
        actor: 'A. Kavitha (Reviewer)',
        action:
          status === 'published'
            ? 'Published Neighbourhood Advisory'
            : 'Dismissed Advisory Draft',
        targetId: draftId,
        details: `Predictive alert draft ${draftId} marked ${status}.`,
      },
      ...prev,
    ]);
    pushToast({
      title:
        status === 'published'
          ? 'Community alert published'
          : 'Alert draft dismissed',
      description: `${draftId} updated.`,
      variant: status === 'published' ? 'success' : 'info',
    });
  };

  const markNotificationsRead = () => {
    setUnreadNotifications(0);
  };

  const logPolicePdfExport = (details: {
    documentRef: string;
    incidentIds: string[];
    stationName: string;
    preparedBy: string;
  }) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ts = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    setAuditLogs((prev) => [
      {
        id: `AUD-${704 + prev.length}`,
        timestamp: ts,
        actor: details.preparedBy || 'Authorized Reviewer',
        action: 'Exported Police Station PDF',
        targetId:
          details.incidentIds.length === 1
            ? details.incidentIds[0]
            : `${details.incidentIds.length} Verified Cases`,
        details: `Generated ${details.documentRef} for ${details.stationName} (${details.incidentIds.join(', ')}).`,
      },
      ...prev,
    ]);
    pushToast({
      title: language === 'ta' ? 'காவல் நிலைய PDF பதிவிறக்கப்பட்டது' : 'Police notification PDF downloaded',
      description:
        language === 'ta'
          ? `${details.documentRef} (${details.incidentIds.length} உறுதிப்படுத்தப்பட்ட புகார்)`
          : `${details.documentRef} · ${details.incidentIds.length} verified incident(s)`,
      variant: 'success',
    });
  };

  const simulateNearbySevereIncident = () => {
    const scenarios: {
      type: IncidentType;
      scamTechnique: string;
      title: string;
      amount: string;
      distanceLabel: string;
      distanceKm: number;
      description: string;
      mapX: number;
      mapY: number;
    }[] = [
      {
        type: 'fake_screenshot',
        scamTechnique: 'Edited UPI Success Screen',
        title: 'Severe Fake UPI Screenshot Alert',
        amount: '₹490',
        distanceLabel: '~320 m away',
        distanceKm: 0.32,
        description:
          'High-priority cluster: 2 nearby grocery and tea shops reported an edited green UPI success screen for ₹490 within 350 m.',
        mapX: 335,
        mapY: 175,
      },
      {
        type: 'fake_confirmation',
        scamTechnique: 'Fake Soundbox / Audio Spoof',
        title: 'Fake Soundbox Audio Spoof Alert',
        amount: '₹850',
        distanceLabel: '~410 m away',
        distanceKm: 0.41,
        description:
          'Nearby bakery and pharmacy reported a customer playing a pre-recorded soundbox voice chime from their pocket phone.',
        mapX: 290,
        mapY: 150,
      },
      {
        type: 'other_suspicious',
        scamTechnique: 'QR Sticker Swap Attempt',
        title: 'Counter QR Tampering Push Alert',
        amount: '₹1,200',
        distanceLabel: '~280 m away',
        distanceKm: 0.28,
        description:
          'Urgent push advisory: 2 shops in your street reported an attempt to paste an unauthorized QR sticker over the billing stand.',
        mapX: 350,
        mapY: 195,
      },
      {
        type: 'not_received',
        scamTechnique: 'Rushed Counter Exit',
        title: 'Unconfirmed Rush-Exit Payment Alert',
        amount: '₹340',
        distanceLabel: '~520 m away',
        distanceKm: 0.52,
        description:
          'High-priority push: Buyer showed pending UPI status and rushed out during evening peak traffic; no bank credit received.',
        mapX: 245,
        mapY: 225,
      },
    ];

    const pick = scenarios[incidents.length % scenarios.length];
    const nextNum = 4820 + incidents.length;
    const id = `UG-2026-${nextNum}`;
    const sampleAlert: FraudIncident = {
      id,
      type: pick.type,
      scamTechnique: pick.scamTechnique,
      title: pick.title,
      zone: `${merchantProfile.zone} Market Zone`,
      cityArea: `${merchantProfile.zone}, ${merchantProfile.city}`,
      distanceLabel: pick.distanceLabel,
      distanceKm: pick.distanceKm,
      timeAgoLabel: 'Just now',
      createdAt: new Date().toISOString().slice(0, 19),
      date: '2026-12-17',
      time: new Date().toTimeString().slice(0, 5),
      amount: pick.amount,
      description: pick.description,
      merchantRef: 'MRC-TN-1049',
      reportsCount: 2,
      confidenceScore: 88,
      confidenceLabel: 'High',
      status: 'elevated_risk',
      reportedByShop: false,
      corroboratedByShop: false,
      evidenceStatus: 'Attached',
      evidenceName: 'live_push_cluster_evidence.png',
      duplicateCheck: 'Cluster Match (2+)',
      advisoryNotes: [
        `Simulated emergency push triggered within ${pick.distanceLabel} of your shop`,
        'Audio siren & voice advisory broadcast to nearby Soundbox merchants',
      ],
      reviewHistory: [
        {
          timestamp: '2026-12-17 21:02',
          actor: 'Geospatial Engine (Live Simulation)',
          note: 'Triggered mock emergency push notification across active merchant views.',
        },
      ],
      mapX: pick.mapX,
      mapY: pick.mapY,
      ageHours: 0.02,
    };

    setIncidents((prev) => [sampleAlert, ...prev]);
    setUnreadNotifications((n) => n + 1);
    setAuditLogs((prev) => [
      {
        id: `AUD-${704 + prev.length}`,
        timestamp: '2026-12-17 21:02',
        actor: 'Live Simulation Test',
        action: 'Emergency Push Simulated',
        targetId: id,
        details: `Simulated emergency push (${pick.scamTechnique}) within ${merchantProfile.alertRadiusKm} km (${sampleAlert.zone}).`,
      },
      ...prev,
    ]);

    triggerAudioAlertForIncident(sampleAlert, true);
    pushToast({
      title:
        language === 'ta'
          ? 'அவசர போலி UPI Push எச்சரிக்கை!'
          : 'Mock emergency push alert triggered!',
      description: `${id} · ${sampleAlert.zone} (${sampleAlert.distanceLabel})`,
      variant: 'error',
    });
  };

  const testAudioAlert = () => {
    const sample =
      incidents.find(
        (i) => i.distanceKm <= merchantProfile.alertRadiusKm && i.status !== 'flagged'
      ) ?? incidents[0];
    if (!sample) return;

    const soundboxOn = merchantProfile.soundboxEnabled;
    const voiceOn = merchantProfile.voiceAlertsEnabled ?? true;
    const sirenPattern = merchantProfile.sirenPattern ?? 'urgent_siren';

    setActiveSevereAlert(sample);
    const speechText = buildAlertSpeechMessage(sample, language);
    setActiveSpeechTranscript(speechText);
    setIsAudioPlaying(true);

    triggerSevereAudioAlert({
      incident: sample,
      language,
      soundboxEnabled: soundboxOn || true,
      voiceEnabled: voiceOn,
      sirenPattern,
      onAudioComplete: () => setIsAudioPlaying(false),
    });
  };

  const resetDemoData = () => {
    stopActiveAudio();
    setActiveSevereAlert(null);
    setIsSimulatedPushAlert(false);
    setActiveSpeechTranscript('');
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(UTR_HISTORY_STORAGE_KEY);
    setLanguage('en');
    setMerchantProfile(DEFAULT_MERCHANT_PROFILE);
    setIncidents(INITIAL_INCIDENTS);
    setRegisteredMerchants(INITIAL_REGISTERED_MERCHANTS);
    setAlertDrafts(INITIAL_ALERT_DRAFTS);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setUnreadNotifications(4);
    setOfflineReportQueue([]);
    setSimulatedOffline(false);
    setReportPrefill(null);
    pushToast({
      title: 'Demo environment reset',
      description: 'Restored illustrative demo data.',
      variant: 'info',
    });
  };

  const activeMerchantRecord =
    registeredMerchants.find(
      (m) => m.shopName === merchantProfile.shopName || m.id === 'M-1041'
    ) ?? registeredMerchants[0];

  const activeShopTrust = computeMerchantTrust(activeMerchantRecord);

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        portal,
        setPortal,
        merchantPage,
        setMerchantPage,
        adminPage,
        setAdminPage,
        merchantProfile,
        updateMerchantProfile,
        registerMerchant,
        incidents,
        submitIncident,
        corroborateIncident,
        updateIncidentStatus,
        requestAdditionalEvidence,
        attachIncidentAiAnalysis,
        logPolicePdfExport,
        registeredMerchants,
        toggleMerchantSuspension,
        alertDrafts,
        updateAlertDraftStatus,
        auditLogs,
        unreadNotifications,
        markNotificationsRead,
        searchQuery,
        setSearchQuery,
        selectedIncidentId,
        setSelectedIncidentId,
        reviewIncidentId,
        setReviewIncidentId,
        toasts,
        pushToast,
        dismissToast,
        activeSevereAlert,
        isSimulatedPushAlert,
        activeSpeechTranscript,
        isAudioPlaying,
        triggerAudioAlertForIncident,
        simulateNearbySevereIncident,
        testAudioAlert,
        stopActiveAudio,
        dismissSevereAlert,
        activeShopTrust,
        offlineReportQueue,
        isBrowserOnline,
        simulatedOffline,
        effectiveOnline,
        setSimulatedOffline,
        syncOfflineQueue,
        reportPrefill,
        setReportPrefill,
        startReportFromPreCheck,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
