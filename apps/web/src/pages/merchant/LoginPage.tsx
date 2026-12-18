import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Phone, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';

export function LoginPage() {
  const { loginMerchant } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/merchant/dashboard';

  const [phone, setPhone] = useState('+91 98401 22419');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^(\+91[\s-]?)?[6-9][0-9]{9}$/.test(phone.replace(/\s+/g, ''))) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setError(null);
    setOtpSent(true);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[0-9]{6}$/.test(otp.trim())) {
      setError('Enter your 6-digit verification code.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await loginMerchant(phone);
      navigate(from, { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto flex flex-col gap-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-text-secondary hover:text-on-surface w-fit"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Home
        </Link>

        <div className="bg-surface-card border border-outline-variant rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-deep-navy text-on-deep-navy flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-on-surface">Merchant Login</h1>
              <p className="text-sm text-text-secondary">
                Sign in with your registered shop mobile number.
              </p>
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="p-3 rounded-lg bg-high-risk-container text-on-high-risk-container text-xs font-medium flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {!otpSent ? (
            <form onSubmit={handleRequestOtp} noValidate className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Mobile Number</span>
                <div className="relative">
                  <Phone className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98401 22419"
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>
              </label>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-lg bg-primary text-on-primary text-sm font-semibold shadow-sm hover:bg-on-primary-container transition-colors"
              >
                Send Verification OTP
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify} noValidate className="flex flex-col gap-4">
              <p className="text-xs text-text-secondary">
                Firebase Phone Auth integration pending — enter any 6 digits (e.g.,{' '}
                <code className="font-mono font-semibold text-on-surface">123456</code>) for{' '}
                <span className="font-semibold text-on-surface">{phone}</span>.
              </p>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">6-Digit OTP</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm font-mono tracking-widest text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] rounded-lg bg-primary text-on-primary text-sm font-semibold shadow-sm hover:bg-on-primary-container transition-colors disabled:opacity-50"
              >
                {submitting ? 'Verifying...' : 'Verify & Open Merchant Portal'}
              </button>
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="text-xs font-semibold text-text-secondary hover:text-on-surface"
              >
                Change mobile number
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-outline-variant flex items-center justify-between text-xs text-text-secondary">
            <span>
              New shop?{' '}
              <Link to="/register" className="font-semibold text-primary hover:underline">
                Register here
              </Link>
            </span>
            <Link to="/admin/login" className="font-semibold text-on-surface hover:underline">
              Admin Login →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
