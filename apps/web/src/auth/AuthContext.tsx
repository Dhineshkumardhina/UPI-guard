import React, { createContext, useContext, useState } from 'react';
import {
  ADMIN_TOKEN_KEY,
  MERCHANT_TOKEN_KEY,
  apiRequest,
} from '@/api/client';
import type { AdminSession, Language, MerchantSession } from '@/types/domain';

const MERCHANT_PROFILE_KEY = 'upi_guard_v2_merchant_session';
const ADMIN_PROFILE_KEY = 'upi_guard_v2_admin_session';

function readStored<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  merchantSession: MerchantSession | null;
  adminSession: AdminSession | null;
  language: Language;
  setLanguage: (lang: Language) => void;
  loginMerchant: (phone: string) => Promise<void>;
  registerMerchant: (input: {
    fullName: string;
    shopName: string;
    category: string;
    zone: string;
    city: string;
    pinCode: string;
    phone: string;
  }) => Promise<void>;
  updateMerchantProfile: (patch: Partial<MerchantSession>) => Promise<void>;
  logoutMerchant: () => void;
  loginAdmin: (email: string) => Promise<void>;
  logoutAdmin: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [merchantSession, setMerchantSession] = useState<MerchantSession | null>(() =>
    readStored<MerchantSession>(MERCHANT_PROFILE_KEY),
  );
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() =>
    readStored<AdminSession>(ADMIN_PROFILE_KEY),
  );
  const [language, setLanguage] = useState<Language>('en');

  const loginMerchant = async (phone: string) => {
    const cleanPhone = phone.replace(/\s+/g, '');
    const subject = `merchant:${cleanPhone}`;
    const tok = await apiRequest<{ access_token: string }>('/auth/dev-token', {
      method: 'POST',
      body: { subject, role: 'merchant_owner', phone: cleanPhone, mfa_verified: false },
    });
    sessionStorage.setItem(MERCHANT_TOKEN_KEY, tok.access_token);

    const sess = await apiRequest<{
      onboarding_required: boolean;
      user_id: string | null;
      merchant_id: string | null;
      full_name: string | null;
    }>('/auth/session', { method: 'POST', scope: 'merchant' });

    if (sess.onboarding_required || !sess.merchant_id) {
      sessionStorage.removeItem(MERCHANT_TOKEN_KEY);
      throw new Error(
        'No merchant account found for this mobile number. Please register your shop first.',
      );
    }

    const [merchant, shops] = await Promise.all([
      apiRequest<{
        id: string;
        business_name: string;
        owner_name: string;
        business_category: string;
        trust_standing: MerchantSession['trustStanding'];
        trust_score: number;
        share_anonymous_zone: boolean;
      }>('/merchants/me', { scope: 'merchant' }),
      apiRequest<
        {
          id: string;
          shop_name: string;
          locality: string;
          city: string;
          state: string;
          pin_code: string;
          alert_radius_m: number;
          audio_alerts_enabled: boolean;
        }[]
      >('/merchants/me/shops', { scope: 'merchant' }),
    ]);

    const primary = shops[0];
    const initials = (merchant.business_name || 'MS')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');

    const next: MerchantSession = {
      userId: sess.user_id ?? '',
      merchantId: merchant.id,
      role: 'merchant_owner',
      fullName: merchant.owner_name,
      shopName: primary?.shop_name ?? merchant.business_name,
      initials: initials || 'MS',
      zone: primary?.locality ?? 'T. Nagar',
      city: primary?.city ?? 'Chennai',
      state: primary?.state ?? 'Tamil Nadu',
      pinCode: primary?.pin_code ?? '600017',
      category: merchant.business_category,
      phone: cleanPhone,
      alertRadiusKm: ((primary?.alert_radius_m ?? 2000) / 1000) as 1 | 2 | 5,
      shareAnonymousZone: merchant.share_anonymous_zone,
      audioAlertsEnabled: primary?.audio_alerts_enabled ?? true,
      smsAlertsEnabled: true,
      language,
      trustStanding: merchant.trust_standing,
      trustScore: merchant.trust_score,
    };
    sessionStorage.setItem(MERCHANT_PROFILE_KEY, JSON.stringify(next));
    setMerchantSession(next);
  };

  const registerMerchant: AuthContextValue['registerMerchant'] = async (input) => {
    const cleanPhone = input.phone.replace(/\s+/g, '');
    const subject = `merchant:${cleanPhone}`;
    const tok = await apiRequest<{ access_token: string }>('/auth/dev-token', {
      method: 'POST',
      body: {
        subject,
        role: 'merchant_owner',
        phone: cleanPhone,
        full_name: input.fullName,
        mfa_verified: false,
      },
    });
    sessionStorage.setItem(MERCHANT_TOKEN_KEY, tok.access_token);

    await apiRequest('/merchants/onboard', {
      method: 'POST',
      scope: 'merchant',
      body: {
        full_name: input.fullName,
        business_name: input.shopName,
        business_category: input.category,
        shop_name: input.shopName,
        address_line: `${input.zone} Main Road`,
        locality: input.zone,
        city: input.city,
        district: input.city,
        state: 'Tamil Nadu',
        pin_code: input.pinCode,
        latitude: 13.0418,
        longitude: 80.2341,
        zone_code: `TN-${input.city.slice(0, 3).toUpperCase()}-${
          input.zone.replace(/[^A-Za-z]/g, '').slice(0, 6).toUpperCase() || 'ZONE'
        }`,
        alert_radius_m: 2000,
        preferred_language: language,
      },
    });

    await loginMerchant(cleanPhone);
  };

  const updateMerchantProfile = async (patch: Partial<MerchantSession>) => {
    await apiRequest('/merchants/me', {
      method: 'PATCH',
      scope: 'merchant',
      body: {
        business_name: patch.shopName,
        business_category: patch.category,
        share_anonymous_zone: patch.shareAnonymousZone,
      },
    });
    setMerchantSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      sessionStorage.setItem(MERCHANT_PROFILE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const logoutMerchant = () => {
    sessionStorage.removeItem(MERCHANT_TOKEN_KEY);
    sessionStorage.removeItem(MERCHANT_PROFILE_KEY);
    setMerchantSession(null);
  };

  const loginAdmin = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const subject = `admin:${cleanEmail}`;
    const tok = await apiRequest<{ access_token: string }>('/auth/dev-token', {
      method: 'POST',
      body: {
        subject,
        role: 'admin',
        email: cleanEmail,
        full_name: 'A. Kavitha',
        mfa_verified: true,
      },
    });
    sessionStorage.setItem(ADMIN_TOKEN_KEY, tok.access_token);

    const me = await apiRequest<{
      user_id: string;
      role: 'admin' | 'reviewer';
      full_name: string;
      email: string | null;
    }>('/auth/me', { scope: 'admin' });

    const next: AdminSession = {
      userId: me.user_id,
      role: me.role,
      fullName: me.full_name,
      email: me.email ?? cleanEmail,
      initials: me.full_name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join(''),
      mfaVerified: true,
    };
    sessionStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(next));
    setAdminSession(next);
  };

  const logoutAdmin = () => {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_PROFILE_KEY);
    setAdminSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        merchantSession,
        adminSession,
        language,
        setLanguage,
        loginMerchant,
        registerMerchant,
        updateMerchantProfile,
        logoutMerchant,
        loginAdmin,
        logoutAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
