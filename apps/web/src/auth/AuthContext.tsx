import React, { createContext, useContext, useState } from 'react';
import { DEV_ADMIN_FIXTURE, DEV_MERCHANT_FIXTURE } from '@/data/fixtures';
import type { AdminSession, Language, MerchantSession } from '@/types/domain';

const MERCHANT_KEY = 'upi_guard_v2_merchant_session';
const ADMIN_KEY = 'upi_guard_v2_admin_session';

function readStored<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  // Strictly isolated sessions: merchant credentials NEVER grant admin access
  merchantSession: MerchantSession | null;
  adminSession: AdminSession | null;
  language: Language;
  setLanguage: (lang: Language) => void;
  loginMerchant: (phone: string) => void;
  registerMerchant: (input: {
    fullName: string;
    shopName: string;
    category: string;
    zone: string;
    city: string;
    pinCode: string;
    phone: string;
  }) => void;
  updateMerchantProfile: (patch: Partial<MerchantSession>) => void;
  logoutMerchant: () => void;
  loginAdmin: (email: string) => void;
  logoutAdmin: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [merchantSession, setMerchantSession] = useState<MerchantSession | null>(() =>
    readStored<MerchantSession>(MERCHANT_KEY),
  );
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() =>
    readStored<AdminSession>(ADMIN_KEY),
  );
  const [language, setLanguage] = useState<Language>('en');

  const loginMerchant = (phone: string) => {
    const next: MerchantSession = {
      ...DEV_MERCHANT_FIXTURE,
      phone: phone.trim() || DEV_MERCHANT_FIXTURE.phone,
    };
    sessionStorage.setItem(MERCHANT_KEY, JSON.stringify(next));
    setMerchantSession(next);
  };

  const registerMerchant: AuthContextValue['registerMerchant'] = (input) => {
    const initials = input.shopName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
    const next: MerchantSession = {
      ...DEV_MERCHANT_FIXTURE,
      fullName: input.fullName,
      shopName: input.shopName,
      initials: initials || 'MS',
      category: input.category,
      zone: input.zone,
      city: input.city,
      pinCode: input.pinCode,
      phone: input.phone,
      trustStanding: 'new',
      trustScore: 50,
    };
    sessionStorage.setItem(MERCHANT_KEY, JSON.stringify(next));
    setMerchantSession(next);
  };

  const updateMerchantProfile = (patch: Partial<MerchantSession>) => {
    setMerchantSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      sessionStorage.setItem(MERCHANT_KEY, JSON.stringify(next));
      return next;
    });
  };

  const logoutMerchant = () => {
    sessionStorage.removeItem(MERCHANT_KEY);
    setMerchantSession(null);
  };

  const loginAdmin = (email: string) => {
    const next: AdminSession = {
      ...DEV_ADMIN_FIXTURE,
      email: email.trim() || DEV_ADMIN_FIXTURE.email,
    };
    sessionStorage.setItem(ADMIN_KEY, JSON.stringify(next));
    setAdminSession(next);
  };

  const logoutAdmin = () => {
    sessionStorage.removeItem(ADMIN_KEY);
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

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
