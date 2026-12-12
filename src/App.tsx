import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Header, type Tab } from './components/Header'
import { Notice, Spinner } from './components/Notice'
import { AnschreibenTab } from './tabs/AnschreibenTab'
import { PrivacyPage } from './pages/PrivacyPage'
import { useAppData } from './state/AppDataContext'

const LebenslaufTab = lazy(() =>
  import('./tabs/LebenslaufTab').then((module) => ({ default: module.LebenslaufTab })),
)
const CombinerTab = lazy(() =>
  import('./tabs/CombinerTab').then((module) => ({ default: module.CombinerTab })),
)
const TrackerTab = lazy(() =>
  import('./tabs/TrackerTab').then((module) => ({ default: module.TrackerTab })),
)

const VALID_TABS: Tab[] = ['anschreiben', 'lebenslauf', 'combiner', 'tracker', 'privacy']

function parseHash(): Tab {
  const hash = window.location.hash.replace(/^#\/?/, '') as Tab
  return VALID_TABS.includes(hash) ? hash : 'anschreiben'
}

function useDarkMode() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('bh.theme')
      if (stored) return stored === 'dark'
      return window.matchMedia('(prefers-color-scheme: dark)').matches
    } catch {
      return false
    }
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try {
      localStorage.setItem('bh.theme', dark ? 'dark' : 'light')
    } catch {
      /* ignore */
    }
  }, [dark])

  return { dark, toggle: () => setDark((value) => !value) }
}

export default function App() {
  const { t } = useTranslation()
  const { storageAvailable } = useAppData()
  const [tab, setTab] = useState<Tab>(() => parseHash())
  const { dark, toggle } = useDarkMode()
  const year = new Date().getFullYear()

  useEffect(() => {
    const onHashChange = () => setTab(parseHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = useCallback((next: Tab) => {
    setTab(next)
    if (window.location.hash.replace(/^#\/?/, '') !== next) {
      window.location.hash = next
    }
    window.scrollTo({ top: 0 })
  }, [])

  return (
    <div className="flex min-h-screen flex-col">
      <Header tab={tab} onNavigate={navigate} dark={dark} onToggleTheme={toggle} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-5 sm:px-4 sm:py-6">
        {!storageAvailable && (
          <Notice tone="warn" className="mb-4">
            {t('common.storageUnavailable')}
          </Notice>
        )}
        <Suspense
          fallback={
            <div className="card flex items-center justify-center gap-3 py-12 text-slate-600 dark:text-slate-300">
              <Spinner className="h-5 w-5" />
              {t('common.loading')}
            </div>
          }
        >
          {tab === 'anschreiben' && <AnschreibenTab />}
          {tab === 'lebenslauf' && <LebenslaufTab />}
          {tab === 'combiner' && <CombinerTab />}
          {tab === 'tracker' && <TrackerTab />}
        </Suspense>
        {tab === 'privacy' && <PrivacyPage onBack={() => navigate('anschreiben')} />}
      </main>

      <footer className="border-t border-slate-200 py-6 dark:border-slate-800">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-4 px-4 text-center">
          <div className="flex flex-col items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <p>{t('app.footer')}</p>
            <button
              type="button"
              className="btn-ghost min-h-0 px-2 py-1 text-xs"
              onClick={() => navigate('privacy')}
            >
              {t('nav.privacy')}
            </button>
          </div>

          <div className="w-full max-w-2xl border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {t('credits.message')}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{t('credits.createdBy', { name: 'Moustafa Askar' })}</span>
              <span aria-hidden="true">·</span>
              <span>© {year}</span>
              <a
                href="https://github.com/Musn0o"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary min-h-0 px-3 py-1.5 text-xs"
                aria-label={t('credits.github')}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="currentColor">
                  <path d="M12 .5C5.73.5.75 5.48.75 11.75c0 4.97 3.22 9.18 7.69 10.67.56.1.77-.24.77-.54 0-.27-.01-1.16-.02-2.1-3.13.68-3.79-1.51-3.79-1.51-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 .1.71 1.36 2.62.97.1-.75.39-1.26.71-1.55-2.5-.28-5.13-1.25-5.13-5.57 0-1.23.44-2.24 1.16-3.03-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.11 1.16a10.8 10.8 0 0 1 2.83-.38c.96 0 1.93.13 2.83.38 2.16-1.46 3.11-1.16 3.11-1.16.61 1.55.23 2.7.11 2.98.72.79 1.16 1.8 1.16 3.03 0 4.33-2.64 5.29-5.15 5.56.4.35.76 1.03.76 2.08 0 1.5-.01 2.71-.01 3.08 0 .3.2.65.78.54a11.26 11.26 0 0 0 7.68-10.67C23.25 5.48 18.27.5 12 .5z" />
                </svg>
                GitHub
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
