import { Languages } from 'lucide-react';
import { useLang } from '../lib/i18n';

export function LangToggle({ className = '' }: { className?: string }) {
  const { lang, toggleLang } = useLang();
  const spanish = lang === 'es';
  return (
    <button
      type="button"
      className={`lang-toggle ${className}`.trim()}
      onClick={toggleLang}
      data-no-i18n
      lang={spanish ? 'en' : 'es'}
      aria-label={spanish ? 'Cambiar a inglés' : 'Switch to Spanish'}
      title={spanish ? 'Cambiar a inglés' : 'Switch to Spanish'}
    >
      <Languages size={13} strokeWidth={1.8} aria-hidden="true" data-no-i18n />
      <span data-no-i18n>{spanish ? 'English' : 'Español'}</span>
    </button>
  );
}
