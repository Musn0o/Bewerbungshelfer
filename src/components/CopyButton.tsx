import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface CopyButtonProps {
  text: string
  label?: string
  className?: string
  disabled?: boolean
}

type CopyStatus = 'idle' | 'copied' | 'failed'

export function CopyButton({ text, label, className = 'btn-primary', disabled }: CopyButtonProps) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<CopyStatus>('idle')
  const [showFallback, setShowFallback] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (status === 'idle') return
    const timer = window.setTimeout(() => setStatus('idle'), 3500)
    return () => window.clearTimeout(timer)
  }, [status])

  useEffect(() => {
    if (showFallback && textareaRef.current) {
      textareaRef.current.focus()
      textareaRef.current.select()
    }
  }, [showFallback])

  const fallbackCopy = (): boolean => {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.focus()
      textarea.select()
      const ok = document.execCommand('copy')
      textarea.remove()
      return ok
    } catch {
      return false
    }
  }

  const handleCopy = async () => {
    if (!text) return
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(text)
      setStatus('copied')
      setShowFallback(false)
      return
    } catch {
      if (fallbackCopy()) {
        setStatus('copied')
        setShowFallback(false)
        return
      }
      setShowFallback(true)
      setStatus('failed')
    }
  }

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={className} onClick={handleCopy} disabled={disabled}>
          {label ?? t('common.copy')}
        </button>
        <span role="status" aria-live="polite" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          {status === 'copied' ? t('common.copied') : ''}
        </span>
      </div>

      {showFallback && (
        <div className="mt-3">
          <p className="mb-2 text-sm font-medium text-amber-800 dark:text-amber-200">
            {t('common.copyFailed')}
          </p>
          <textarea
            ref={textareaRef}
            readOnly
            value={text}
            onFocus={(event) => event.currentTarget.select()}
            className="input h-40 font-mono text-xs"
            aria-label={label ?? t('common.copy')}
          />
          <button
            type="button"
            className="btn-secondary mt-2"
            onClick={() => setShowFallback(false)}
          >
            {t('common.close')}
          </button>
        </div>
      )}
    </div>
  )
}
