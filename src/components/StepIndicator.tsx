import { useTranslation } from 'react-i18next'

interface StepIndicatorProps {
  steps: string[]
  current: number
  onSelect?: (index: number) => void
}

export function StepIndicator({ steps, current, onSelect }: StepIndicatorProps) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('common.step')} className="w-full">
      <ol className="flex w-full items-stretch gap-2">
        {steps.map((step, index) => {
          const isActive = index === current
          const isDone = index < current
          return (
            <li key={step} className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onSelect?.(index)}
                aria-current={isActive ? 'step' : undefined}
                className={`flex h-full w-full items-center gap-2 rounded-xl border px-2 py-2 text-start transition sm:px-3 ${
                  isActive
                    ? 'border-brand-500 bg-brand-50 text-brand-900 dark:border-brand-500 dark:bg-brand-950/60 dark:text-brand-100'
                    : isDone
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    isActive
                      ? 'bg-brand-600 text-white'
                      : isDone
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isDone ? '✓' : index + 1}
                </span>
                <span className="truncate text-xs font-semibold leading-tight sm:text-sm">{step}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
