import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';

export function RegisterPage() {
  const { registerMerchant } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [shopName, setShopName] = useState('');
  const [category, setCategory] = useState('Tea Shop & Snacks');
  const [zone, setZone] = useState('T. Nagar');
  const [city, setCity] = useState('Chennai');
  const [pinCode, setPinCode] = useState('');
  const [phone, setPhone] = useState('');
  const [acceptedSafety, setAcceptedSafety] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = 'Please enter the shop owner name.';
    if (shopName.trim().length < 2) next.shopName = 'Please enter your shop or business name.';
    if (!/^[1-9][0-9]{5}$/.test(pinCode.trim())) {
      next.pinCode = 'Enter a valid 6-digit Indian PIN code (e.g., 600017).';
    }
    if (!/^(\+91[\s-]?)?[6-9][0-9]{9}$/.test(phone.replace(/\s+/g, ''))) {
      next.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!acceptedSafety) {
      next.acceptedSafety = 'Please confirm you will never upload UPI PINs, OTPs, or passwords.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await registerMerchant({
        fullName: fullName.trim(),
        shopName: shopName.trim(),
        category,
        zone: zone.trim(),
        city: city.trim(),
        pinCode: pinCode.trim(),
        phone: phone.trim(),
      });
      navigate('/merchant/dashboard', { replace: true });
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to register merchant.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col justify-center py-10 px-4">
      <div className="max-w-xl w-full mx-auto flex flex-col gap-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-text-secondary hover:text-on-surface w-fit"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Home
        </Link>

        <div className="bg-surface-card border border-outline-variant rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-deep-navy text-on-deep-navy flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-on-surface">Register Your Shop</h1>
              <p className="text-sm text-text-secondary">
                Join the hyperlocal merchant protection network. No bank login required.
              </p>
            </div>
          </div>

          {submitError ? (
            <div
              role="alert"
              className="p-3 rounded-lg bg-high-risk-container text-on-high-risk-container text-xs font-medium flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Owner Full Name *</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Murugan Selvam"
                  aria-invalid={Boolean(errors.fullName)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                {errors.fullName ? (
                  <span className="text-xs text-high-risk flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {errors.fullName}
                  </span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Shop / Business Name *</span>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g., Sri Murugan Tea & Snacks"
                  aria-invalid={Boolean(errors.shopName)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                {errors.shopName ? (
                  <span className="text-xs text-high-risk flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {errors.shopName}
                  </span>
                ) : null}
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Business Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
                >
                  <option>Tea Shop &amp; Snacks</option>
                  <option>Grocery &amp; General</option>
                  <option>Pharmacy</option>
                  <option>Bakery &amp; Sweets</option>
                  <option>Restaurant / Tiffin Centre</option>
                  <option>Electronics / Mobile Store</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Mobile Number (OTP) *</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98401 22419"
                  aria-invalid={Boolean(errors.phone)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                {errors.phone ? (
                  <span className="text-xs text-high-risk flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {errors.phone}
                  </span>
                ) : null}
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Locality / Zone</span>
                <input
                  type="text"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">City</span>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">PIN Code *</span>
                <input
                  type="text"
                  maxLength={6}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  placeholder="600017"
                  aria-invalid={Boolean(errors.pinCode)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface font-mono"
                />
                {errors.pinCode ? (
                  <span className="text-xs text-high-risk">{errors.pinCode}</span>
                ) : null}
              </label>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-surface-secondary border border-outline-variant cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedSafety}
                onChange={(e) => setAcceptedSafety(e.target.checked)}
                className="mt-1 rounded border-outline text-primary focus:ring-primary"
              />
              <span className="text-xs text-on-surface-secondary">
                I understand UPI Guard 2.0 is a collaborative fraud intelligence tool (not a bank or
                payment app) and I will never upload UPI PINs, OTPs, or banking passwords.
              </span>
            </label>
            {errors.acceptedSafety ? (
              <span className="text-xs text-high-risk">{errors.acceptedSafety}</span>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full min-h-[46px] rounded-lg bg-primary text-on-primary text-sm font-semibold shadow-sm hover:bg-on-primary-container transition-colors disabled:opacity-50"
            >
              {submitting ? 'Creating Merchant Account...' : 'Create Merchant Account'}
            </button>
          </form>

          <p className="text-center text-sm text-text-secondary">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Sign in to Merchant Portal
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
