import { useTranslation } from 'react-i18next'

interface PrivacyPageProps {
  onBack: () => void
}

export function PrivacyPage({ onBack }: PrivacyPageProps) {
  const { t } = useTranslation()
  return (
    <div className="space-y-5">
      <button type="button" className="btn-secondary" onClick={onBack}>
        {t('privacy.back')}
      </button>
      <div className="card space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('privacy.title')}</h1>
        <p className="text-base font-semibold text-brand-800 dark:text-brand-200">{t('privacy.lead')}</p>
        {(['p1', 'p2', 'p3', 'p4', 'p5'] as const).map((key) => (
          <p key={key} className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {t(`privacy.${key}`)}
          </p>
        ))}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
          {t('app.privacyShort')}
        </div>
      </div>
    </div>
  )
}
