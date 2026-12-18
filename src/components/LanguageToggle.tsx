import { useApp } from '../context/AppContext';

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useApp();

  return (
    <div
      role="group"
      aria-label="Language selector"
      className="inline-flex items-center rounded border border-outline-variant bg-surface-secondary p-0.5 shrink-0"
    >
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`${
          compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1 text-xs'
        } rounded-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          language === 'en'
            ? 'bg-surface-card text-on-surface shadow-sm'
            : 'text-on-surface-secondary hover:text-on-surface'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage('ta')}
        className={`${
          compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1 text-xs'
        } rounded-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          language === 'ta'
            ? 'bg-surface-card text-on-surface shadow-sm'
            : 'text-on-surface-secondary hover:text-on-surface'
        }`}
      >
        தமிழ்
      </button>
    </div>
  );
}
