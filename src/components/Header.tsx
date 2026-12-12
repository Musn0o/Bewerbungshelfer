import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGS, type Lang } from '../i18n'

export type Tab = 'anschreiben' | 'lebenslauf' | 'combiner' | 'tracker' | 'privacy'

interface HeaderProps {
  tab: Tab
  onNavigate: (tab: Tab) => void
  dark: boolean
  onToggleTheme: () => void
}

export function Header({ tab, onNavigate, dark, onToggleTheme }: HeaderProps) {
  const { t, i18n } = useTranslation()
  const currentLang = (i18n.resolvedLanguage ?? i18n.language ?? 'de').slice(0, 2)

  const navItems: Array<{ id: Tab; label: string }> = [
    { id: 'anschreiben', label: t('nav.anschreiben') },
    { id: 'lebenslauf', label: t('nav.lebenslauf') },
    { id: 'combiner', label: t('nav.combiner') },
    { id: 'tracker', label: t('nav.tracker') },
    { id: 'privacy', label: t('nav.privacy') },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto max-w-5xl px-3 pb-2 pt-3 sm:px-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('anschreiben')}
            className="flex min-w-0 items-center gap-2 rounded-lg text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white dark:bg-brand-600">
              <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M7 3h7l4 4v14H7z" strokeLinejoin="round" />
                <path d="M10 12h6M10 16h6M10 8h3" strokeLinecap="round" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-bold leading-tight text-slate-900 dark:text-white">
                {t('app.name')}
              </span>
              <span className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
                {t('app.tagline')}
              </span>
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <label className="sr-only" htmlFor="language-select">
              {t('lang.label')}
            </label>
            <select
              id="language-select"
              value={currentLang}
              onChange={(event) => void i18n.changeLanguage(event.target.value as Lang)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            >
              {SUPPORTED_LANGS.map((lang) => (
                <option key={lang} value={lang}>
                  {t(`lang.${lang}`)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={dark ? t('app.lightMode') : t('app.darkMode')}
              title={dark ? t('app.lightMode') : t('app.darkMode')}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {dark ? (
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" strokeLinejoin="round" />
                </svg>
              )}
            </button>
          </div>
        </div>

        <nav aria-label={t('nav.menu')} className="mt-3 flex gap-1 overflow-x-auto pb-0.5">
          {navItems.map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`shrink-0 rounded-t-lg border-b-2 px-3 py-2 text-sm font-semibold transition ${
                  active
                    ? 'border-brand-600 text-brand-800 dark:border-brand-400 dark:text-brand-200'
                    : 'border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </nav>
      </div>
      <div className="border-t border-brand-100 bg-brand-50/80 py-1.5 dark:border-brand-950 dark:bg-brand-950/40">
        <p className="mx-auto flex max-w-5xl items-center justify-center gap-1.5 px-3 text-xs font-medium text-brand-800 dark:text-brand-200">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="4" y="10" width="16" height="10" rx="2" />
            <path d="M8 10V7a4 4 0 1 1 8 0v3" strokeLinecap="round" />
          </svg>
          {t('app.privacyBanner')}
        </p>
      </div>
    </header>
  )
}
