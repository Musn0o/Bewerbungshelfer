import { useState } from 'react'
import { useTranslation } from 'react-i18next'

export function HowItWorks() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <details
      className="card group"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold text-brand-800 dark:text-brand-200">
        <span>{t('app.howItWorksTitle')}</span>
        <span aria-hidden="true" className="text-xl transition group-open:rotate-45">
          +
        </span>
      </summary>
      <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {t('app.howItWorks')}
      </p>
      <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        {t('app.example')}
      </p>

      <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
        <p className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          {t('video.title')}
        </p>
        {open && (
          <div className="aspect-video overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
            <iframe
              className="h-full w-full"
              src="https://www.youtube-nocookie.com/embed/iYjAwfZAKuY"
              title={t('video.title')}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        )}
        <a
          href="https://youtu.be/iYjAwfZAKuY"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-sm font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-300"
        >
          {t('video.watch')} ↗
        </a>
      </div>
    </details>
  )
}
