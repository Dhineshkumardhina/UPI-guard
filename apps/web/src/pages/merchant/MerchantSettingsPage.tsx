import { useState } from 'react';
import { Bell, CheckCircle2, Lock } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';

export function MerchantSettingsPage() {
  const { merchantSession, updateMerchantProfile, language, setLanguage } = useAuth();
  const [alertRadiusKm, setAlertRadiusKm] = useState<1 | 2 | 5>(
    merchantSession?.alertRadiusKm ?? 2,
  );
  const [audioAlerts, setAudioAlerts] = useState(merchantSession?.audioAlertsEnabled ?? true);
  const [smsAlerts, setSmsAlerts] = useState(merchantSession?.smsAlertsEnabled ?? true);
  const [anonymousZone, setAnonymousZone] = useState(merchantSession?.shareAnonymousZone ?? true);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateMerchantProfile({
      alertRadiusKm,
      audioAlertsEnabled: audioAlerts,
      smsAlertsEnabled: smsAlerts,
      shareAnonymousZone: anonymousZone,
      language,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="max-w-3xl flex flex-col gap-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">Settings</h1>
        <p className="text-sm text-text-secondary">
          Configure hyperlocal alert radius, counter notifications, language, and location privacy.
        </p>
      </div>

      <form onSubmit={handleSave} className="flex flex-col gap-5">
        <section className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary" />
            <h2 className="text-base font-semibold text-on-surface">Alert Radius &amp; Delivery</h2>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">
              Neighbourhood Alert Radius
            </span>
            <div className="grid grid-cols-3 gap-3">
              {([1, 2, 5] as const).map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => setAlertRadiusKm(km)}
                  className={`py-2.5 rounded-lg border text-sm font-semibold transition-colors ${
                    alertRadiusKm === km
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-outline-variant bg-surface-card text-text-secondary hover:text-on-surface'
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 py-2 border-t border-outline-variant cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-on-surface">Counter Audio Alert Chimes</p>
              <p className="text-xs text-text-secondary">
                Play audible counter warning for severe verified alerts within radius.
              </p>
            </div>
            <input
              type="checkbox"
              checked={audioAlerts}
              onChange={(e) => setAudioAlerts(e.target.checked)}
              className="w-4 h-4 rounded text-primary focus:ring-primary"
            />
          </label>

          <label className="flex items-center justify-between gap-4 py-2 border-t border-outline-variant cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-on-surface">Web Push &amp; SMS Advisories</p>
              <p className="text-xs text-text-secondary">
                Receive severe alerts via FCM push notifications when app is in background.
              </p>
            </div>
            <input
              type="checkbox"
              checked={smsAlerts}
              onChange={(e) => setSmsAlerts(e.target.checked)}
              className="w-4 h-4 rounded text-primary focus:ring-primary"
            />
          </label>
        </section>

        <section className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-primary" />
            <h2 className="text-base font-semibold text-on-surface">Privacy &amp; Language</h2>
          </div>

          <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-on-surface">
                Share Generalized ~500 m Zone Only
              </p>
              <p className="text-xs text-text-secondary">
                Recommended. Keeps exact shop address private on the community map.
              </p>
            </div>
            <input
              type="checkbox"
              checked={anonymousZone}
              onChange={(e) => setAnonymousZone(e.target.checked)}
              className="w-4 h-4 rounded text-primary focus:ring-primary"
            />
          </label>

          <label className="flex items-center justify-between gap-4 py-2 border-t border-outline-variant">
            <div>
              <p className="text-sm font-semibold text-on-surface">Preferred Display Language</p>
              <p className="text-xs text-text-secondary">Used for alerts and advisory summaries.</p>
            </div>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'ta')}
              className="min-h-[40px] rounded-lg border border-outline bg-surface-card text-sm px-3"
            >
              <option value="en">English (EN)</option>
              <option value="ta">தமிழ் (Tamil)</option>
            </select>
          </label>
        </section>

        <div className="flex items-center justify-between">
          {saved ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-safe">
              <CheckCircle2 className="w-4 h-4" /> Preferences saved
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="px-6 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container"
          >
            Save Preferences
          </button>
        </div>
      </form>
    </div>
  );
}
