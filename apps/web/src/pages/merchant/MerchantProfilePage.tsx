import { useState } from 'react';
import { CheckCircle2, MapPin, ShieldCheck, Store } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { TrustStandingBadge } from '@/components/ui/StatusBadge';

export function MerchantProfilePage() {
  const { merchantSession, updateMerchantProfile } = useAuth();
  const [shopName, setShopName] = useState(merchantSession?.shopName ?? '');
  const [fullName, setFullName] = useState(merchantSession?.fullName ?? '');
  const [category, setCategory] = useState(merchantSession?.category ?? 'Tea Shop & Snacks');
  const [zone, setZone] = useState(merchantSession?.zone ?? 'T. Nagar');
  const [pinCode, setPinCode] = useState(merchantSession?.pinCode ?? '600017');
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateMerchantProfile({ shopName, fullName, category, zone, pinCode });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">Merchant Profile</h1>
        <p className="text-sm text-text-secondary">
          Manage your shop details, neighbourhood zone anchor, and merchant trust standing.
        </p>
      </div>

      {/* Trust Standing Card */}
      <section className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-base">
            {merchantSession?.initials}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-on-surface">
                {merchantSession?.shopName}
              </h2>
              {merchantSession ? (
                <TrustStandingBadge standing={merchantSession.trustStanding} />
              ) : null}
            </div>
            <p className="text-xs text-text-secondary mt-0.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {merchantSession?.zone}, {merchantSession?.city} · PIN {merchantSession?.pinCode}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-secondary">
          <ShieldCheck className="w-5 h-5 text-safe" />
          <div>
            <p className="text-xs text-text-secondary">Advisory Trust Score</p>
            <p className="text-lg font-bold font-mono text-on-surface tabular-nums">
              {merchantSession?.trustScore ?? 88} / 100
            </p>
          </div>
        </div>
      </section>

      {/* Edit Form */}
      <form
        onSubmit={handleSave}
        className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-5"
      >
        <div className="flex items-center gap-2">
          <Store className="w-5 h-5 text-primary" />
          <h2 className="text-base font-semibold text-on-surface">Shop Details</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">Shop Name</span>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">Owner Name</span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">Business Category</span>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">Neighbourhood Zone</span>
            <input
              type="text"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">PIN Code</span>
            <input
              type="text"
              maxLength={6}
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm font-mono text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">Registered Mobile</span>
            <input
              type="text"
              disabled
              value={merchantSession?.phone ?? ''}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-outline-variant bg-surface-secondary text-sm text-text-secondary"
            />
          </label>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
          {saved ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-safe">
              <CheckCircle2 className="w-4 h-4" /> Profile updated in local dev session
            </span>
          ) : (
            <span className="text-xs text-text-secondary">
              Exact coordinates are never exposed to other merchants.
            </span>
          )}
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container"
          >
            Save Profile Changes
          </button>
        </div>
      </form>
    </div>
  );
}
