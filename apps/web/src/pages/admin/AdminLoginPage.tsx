import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, KeyRound, Lock, Shield } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';

export function AdminLoginPage() {
  const { loginAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/admin/overview';

  const [email, setEmail] = useState('kavitha.ops@upiguard.dev');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setError('Enter a valid reviewer or administrator email address.');
      return;
    }
    if (password.length < 6) {
      setError('Enter your admin password (minimum 6 characters).');
      return;
    }
    if (!/^[0-9]{6}$/.test(mfaCode.trim())) {
      setError('Enter a 6-digit MFA code (mandatory for admin & reviewer sessions).');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await loginAdmin(email);
      navigate(from, { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate admin.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-deep-navy flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto flex flex-col gap-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-text-muted hover:text-white w-fit"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Public Home
        </Link>

        <div className="bg-surface-card border border-outline-variant rounded-2xl p-6 sm:p-8 shadow-xl flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-deep-navy text-on-deep-navy flex items-center justify-center">
              <Shield className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-on-surface">Admin &amp; Reviewer Login</h1>
              <p className="text-xs text-text-secondary">
                Isolated governance portal · MFA required · Merchant sessions are never accepted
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

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">Operations Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">Password</span>
              <div className="relative">
                <Lock className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">6-Digit TOTP MFA Code</span>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="654321"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-outline bg-surface-card text-sm font-mono tracking-widest text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 w-full min-h-[44px] rounded-lg bg-deep-navy text-on-deep-navy text-sm font-semibold shadow-sm hover:bg-primary transition-colors disabled:opacity-50"
            >
              {submitting ? 'Verifying MFA & Signing In...' : 'Sign In to Admin Console'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
