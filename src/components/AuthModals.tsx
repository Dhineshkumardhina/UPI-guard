import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ZONE_OPTIONS } from '../data/seed';
import { Language } from '../types';

export function LoginModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { setPortal, setMerchantPage, setAdminPage, language, pushToast } = useApp();
  const [roleTab, setRoleTab] = useState<'merchant' | 'admin'>('merchant');

  // Merchant mobile + OTP state
  const [phone, setPhone] = useState('+91 98401 22419');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('482910');

  // Admin email + password + MFA state
  const [adminEmail, setAdminEmail] = useState('kavitha.a@upiguard.org');
  const [adminPass, setAdminPass] = useState('••••••••••••');
  const [adminMfaStep, setAdminMfaStep] = useState(false);
  const [adminOtp, setAdminOtp] = useState('739204');
  const [forgotPassMode, setForgotPassMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  if (!open) return null;

  const handleMerchantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpSent) {
      setOtpSent(true);
      pushToast({
        title: 'Demo OTP sent',
        description: `Verification code sent to ${phone}.`,
        variant: 'info',
      });
      return;
    }
    setPortal('merchant');
    setMerchantPage('dashboard');
    onClose();
  };

  const handleAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminMfaStep) {
      setAdminMfaStep(true);
      pushToast({
        title: 'MFA verification required',
        description: 'Enter the 6-digit authenticator code to proceed.',
        variant: 'info',
      });
      return;
    }
    setPortal('admin');
    setAdminPage('overview');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-deep-navy/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div className="bg-surface-card border border-outline-variant rounded-lg shadow-xl max-w-md w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-deep-navy text-on-deep-navy flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h2
              id="login-modal-title"
              className="font-title text-lg font-semibold text-on-surface"
            >
              {language === 'ta' ? 'UPI Guard 2.0 உள்நுழைவு' : 'Secure Login'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="w-9 h-9 rounded border border-outline-variant flex items-center justify-center text-text-secondary hover:bg-surface-secondary cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Role Switcher Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 p-1 rounded bg-surface-secondary border border-outline-variant">
            <button
              type="button"
              onClick={() => {
                setRoleTab('merchant');
                setForgotPassMode(false);
              }}
              className={`py-2 rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
                roleTab === 'merchant'
                  ? 'bg-surface-card text-on-surface shadow-sm'
                  : 'text-text-secondary hover:text-on-surface'
              }`}
            >
              Merchant Login
            </button>
            <button
              type="button"
              onClick={() => setRoleTab('admin')}
              className={`py-2 rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
                roleTab === 'admin'
                  ? 'bg-surface-card text-on-surface shadow-sm'
                  : 'text-text-secondary hover:text-on-surface'
              }`}
            >
              Admin Reviewer Login
            </button>
          </div>
        </div>

        {roleTab === 'merchant' ? (
          <form onSubmit={handleMerchantSubmit} className="p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-safe bg-safe-container/60 px-3 py-2 rounded">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Secure mobile OTP login · Never asks for bank PIN</span>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">
                {language === 'ta' ? 'மொபைல் எண்' : 'Mobile Number'}
              </span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            {otpSent && (
              <div className="flex flex-col gap-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface">
                    Enter 6-digit OTP (Illustrative Demo)
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface font-mono tracking-widest focus:border-primary focus:outline-none"
                  />
                </label>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      pushToast({
                        title: 'OTP resent',
                        description: 'Fresh demo code sent to your mobile.',
                        variant: 'info',
                      })
                    }
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Resend OTP</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortal('merchant');
                      setMerchantPage('support');
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 text-text-secondary hover:text-on-surface cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>Help &amp; Support</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[44px] px-4 py-2.5 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Store className="w-4 h-4" />
              <span>
                {otpSent ? 'Verify OTP & Open Merchant Dashboard' : 'Send Login OTP'}
              </span>
            </button>
          </form>
        ) : forgotPassMode ? (
          <div className="p-6 flex flex-col gap-4">
            <h3 className="font-title text-base font-semibold text-on-surface">
              Reset Administrator Password
            </h3>
            <p className="text-xs text-text-secondary">
              Enter your authorised reviewer email to receive a password reset link.
            </p>
            <input
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
            />
            {resetSent && (
              <div className="bg-safe-container text-on-safe-container text-xs font-semibold px-3 py-2 rounded flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Recovery instructions sent to {adminEmail}.</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setForgotPassMode(false)}
                className="text-xs font-semibold text-text-secondary hover:text-on-surface cursor-pointer"
              >
                Back to Admin Login
              </button>
              <button
                type="button"
                onClick={() => setResetSent(true)}
                className="px-4 py-2 rounded bg-deep-navy text-on-deep-navy text-xs font-semibold cursor-pointer"
              >
                Send Recovery Link
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAdminSubmit} className="p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-on-info-container bg-info-container px-3 py-2 rounded">
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>Authorised Reviewer Access · MFA Protected</span>
            </div>

            {!adminMfaStep ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface">
                    Reviewer Email
                  </span>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface">
                    Password
                  </span>
                  <input
                    type="password"
                    required
                    value={adminPass}
                    onChange={(e) => setAdminPass(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                  />
                </label>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setForgotPassMode(true)}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              </>
            ) : (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">
                  OTP / MFA Verification Code
                </span>
                <input
                  type="text"
                  required
                  value={adminOtp}
                  onChange={(e) => setAdminOtp(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm font-mono tracking-widest text-on-surface"
                />
              </label>
            )}

            <button
              type="submit"
              className="w-full min-h-[44px] px-4 py-2.5 rounded bg-deep-navy text-on-deep-navy text-sm font-semibold hover:opacity-95 cursor-pointer"
            >
              {adminMfaStep
                ? 'Verify MFA & Open Admin Overview'
                : 'Continue to MFA Verification'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function RegisterModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { registerMerchant, language, pushToast } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Personal & OTP
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('482910');

  // Step 2: Shop Details
  const [shopName, setShopName] = useState('');
  const [category, setCategory] = useState('Tea Shop & Bakery');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Chennai');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [pinCode, setPinCode] = useState('600017');
  const [prefLang, setPrefLang] = useState<Language>(language);

  // Step 3: Location & Consent
  const [selectedZone, setSelectedZone] = useState(ZONE_OPTIONS[0].name);
  const [mapCoords, setMapCoords] = useState({ x: 200, y: 110 });
  const [consent, setConsent] = useState(true);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleNextStep1 = () => {
    if (!fullName.trim() || !phone.trim()) {
      setError('Please enter your full name and mobile number.');
      return;
    }
    if (!otpSent) {
      setOtpSent(true);
      setError('');
      pushToast({
        title: 'Demo OTP sent',
        description: `Verification code sent to ${phone}.`,
        variant: 'info',
      });
      return;
    }
    setError('');
    setStep(2);
  };

  const handleNextStep2 = () => {
    if (!shopName.trim() || !city.trim() || !pinCode.trim()) {
      setError('Please complete your shop name, city, and PIN code.');
      return;
    }
    setError('');
    setStep(3);
  };

  const handleFinalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) {
      setError('Please accept the privacy and terms consent to continue.');
      return;
    }
    registerMerchant({
      fullName,
      shopName,
      ownerName: fullName.split(' ')[0] || 'Merchant',
      address,
      zone: selectedZone.replace(' Zone', ''),
      city,
      state: stateName,
      pinCode,
      category,
      phone,
      preferredLanguage: prefLang,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-deep-navy/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-modal-title"
    >
      <div className="bg-surface-card border border-outline-variant rounded-lg shadow-xl max-w-xl w-full overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
          <div>
            <h2
              id="register-modal-title"
              className="font-title text-lg font-semibold text-on-surface"
            >
              Register as Merchant · Step {step} of 3
            </h2>
            <p className="text-xs text-text-secondary">
              No bank credentials or UPI PIN required
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close registration modal"
            className="w-9 h-9 rounded border border-outline-variant flex items-center justify-center text-text-secondary hover:bg-surface-secondary cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="px-6 pt-4 grid grid-cols-3 gap-2 text-xs font-semibold">
          {['1. Mobile & OTP', '2. Shop Details', '3. Location & Consent'].map(
            (label, idx) => {
              const s = idx + 1;
              return (
                <div
                  key={label}
                  className={`py-1.5 px-2.5 rounded text-center ${
                    step === s
                      ? 'bg-primary text-on-primary'
                      : step > s
                        ? 'bg-safe-container text-on-safe-container'
                        : 'bg-surface-secondary text-text-secondary'
                  }`}
                >
                  {label}
                </div>
              );
            }
          )}
        </div>

        <form
          onSubmit={handleFinalSubmit}
          className="p-6 overflow-y-auto flex flex-col gap-4"
        >
          {error && (
            <div className="bg-high-risk-container text-on-high-risk-container text-xs font-semibold px-3 py-2 rounded">
              {error}
            </div>
          )}

          {step === 1 && (
            <>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">
                  Full Name *
                </span>
                <input
                  type="text"
                  placeholder="e.g., Murugan Selvam"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setError('');
                  }}
                  className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">
                  Mobile Number *
                </span>
                <input
                  type="tel"
                  placeholder="+91 98XXX XXXXX"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setError('');
                  }}
                  className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>

              {otpSent && (
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface">
                    OTP Verification (Demo Code)
                  </span>
                  <input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm font-mono tracking-widest text-on-surface"
                  />
                </label>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleNextStep1}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container cursor-pointer"
                >
                  <span>{otpSent ? 'Verify & Continue' : 'Send OTP'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface">
                    Shop Name *
                  </span>
                  <input
                    type="text"
                    placeholder="e.g., Lakshmi General Store"
                    value={shopName}
                    onChange={(e) => {
                      setShopName(e.target.value);
                      setError('');
                    }}
                    className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface">
                    Business Category
                  </span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                  >
                    <option>Tea Shop &amp; Bakery</option>
                    <option>Grocery Store</option>
                    <option>Street Vendor</option>
                    <option>Local Restaurant</option>
                    <option>Pharmacy / Medical</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">
                  Shop Address
                </span>
                <input
                  type="text"
                  placeholder="Street name and shop door number"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface">City *</span>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface">State</span>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-on-surface">
                    PIN Code *
                  </span>
                  <input
                    type="text"
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm font-mono text-on-surface"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">
                  Preferred Language
                </span>
                <select
                  value={prefLang}
                  onChange={(e) => setPrefLang(e.target.value as Language)}
                  className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                >
                  <option value="en">English</option>
                  <option value="ta">தமிழ் (Tamil)</option>
                </select>
              </label>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded border border-outline-variant text-sm font-semibold text-on-surface cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextStep2}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container cursor-pointer"
                >
                  <span>Shop Location</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="bg-info-container border border-info/30 rounded-md p-3 text-xs text-on-info-container">
                <strong>Location Privacy:</strong> Your shop location is used only to deliver alerts within your chosen radius. Exact shop coordinates are never shown publicly.
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">
                  Select Neighbourhood Zone
                </span>
                <select
                  value={selectedZone}
                  onChange={(e) => setSelectedZone(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded border border-outline bg-surface-card text-sm text-on-surface"
                >
                  {ZONE_OPTIONS.map((z) => (
                    <option key={z.name} value={z.name}>
                      {z.name} ({z.cityArea})
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <p className="text-xs font-semibold text-on-surface mb-1.5">
                  Tap map to place approximate shop marker
                </p>
                <svg
                  viewBox="0 0 400 180"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.round(((e.clientX - rect.left) / rect.width) * 400);
                    const y = Math.round(((e.clientY - rect.top) / rect.height) * 180);
                    setMapCoords({ x, y });
                  }}
                  className="w-full h-40 rounded bg-surface-secondary border border-outline-variant cursor-crosshair"
                  role="img"
                  aria-label="Shop location selection map"
                >
                  <path
                    d="M0 45 H400 M0 95 H400 M0 140 H400 M90 0 V180 M200 0 V180 M310 0 V180"
                    stroke="#CBD5E1"
                    strokeWidth="1.5"
                    fill="none"
                  />
                  <circle
                    cx={mapCoords.x}
                    cy={mapCoords.y}
                    r="42"
                    fill="#2563EB"
                    fillOpacity="0.12"
                    stroke="#2563EB"
                    strokeDasharray="4 4"
                  />
                  <g transform={`translate(${mapCoords.x - 10}, ${mapCoords.y - 10})`}>
                    <rect width="20" height="20" rx="5" fill="#2563EB" />
                  </g>
                </svg>
                <p className="text-xs text-text-secondary mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  <span>Generalized ~300 m zone selected around {selectedZone}</span>
                </p>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 rounded text-primary"
                />
                <span>
                  I agree to the UPI Guard 2.0 Merchant Guidelines &amp; Privacy Policy and understand that submitted reports undergo review before verification.
                </span>
              </label>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded border border-outline-variant text-sm font-semibold text-on-surface cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container cursor-pointer"
                >
                  Complete Registration
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
