import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getText } from '../i18n';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { language, pushToast } = useApp();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = getText(language);

  if (isInstalled) {
    return null;
  }

  const handleInstall = async () => {
    const accepted = await install();
    if (accepted) {
      pushToast({
        title:
          language === 'ta'
            ? 'UPI Guard 2.0 செயலி நிறுவப்பட்டது'
            : 'UPI Guard 2.0 installed',
        description:
          language === 'ta'
            ? 'இப்போது உங்கள் முகப்புத் திரையிலிருந்து ஆஃப்லைனிலும் இயக்கலாம்.'
            : 'Launch from your home screen with offline report queue support.',
        variant: 'success',
      });
    }
  };

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={handleInstall}
        className={`inline-flex items-center gap-1.5 rounded bg-primary text-on-primary font-semibold hover:bg-on-primary-container transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{t.pwaOffline.installBtn}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded border border-outline-variant bg-surface-card text-on-surface font-semibold hover:bg-surface-secondary transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
          <span>{t.pwaOffline.installIosBtn}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.pwaOffline.iosModalTitle}
            className="fixed inset-0 z-50 flex items-center justify-center bg-deep-navy/60 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-lg border border-outline-variant bg-surface-card p-5 shadow-xl flex flex-col gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-base font-semibold text-on-surface">
                  {t.pwaOffline.iosModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t.pwaOffline.closeBtn}
                  className="w-8 h-8 rounded border border-outline-variant flex items-center justify-center text-text-secondary cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-text-secondary space-y-2 list-decimal pl-5">
                <li className="leading-relaxed">
                  <span className="inline-flex items-center gap-1 text-on-surface font-medium">
                    <Share className="w-3.5 h-3.5 text-primary inline" />
                    {t.pwaOffline.iosStep1}
                  </span>
                </li>
                <li className="leading-relaxed">{t.pwaOffline.iosStep2}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded bg-deep-navy text-white text-xs font-semibold cursor-pointer"
              >
                {t.pwaOffline.closeBtn}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
