import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Notice } from '../components/Notice'
import { trackerToCsv } from '../lib/csv'
import { toLocalIsoDate } from '../lib/date'
import { downloadText } from '../lib/download'
import { buildBackup, parseBackup } from '../lib/storage'
import { sanitizeFilename } from '../lib/sanitize'
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type TrackerEntry,
  getLastName,
  newId,
} from '../lib/types'
import { useAppData } from '../state/AppDataContext'

type SortBy = 'date' | 'company' | 'status'

export function TrackerTab() {
  const { t } = useTranslation()
  const { data, setData, resetAll } = useAppData()
  const [sortBy, setSortBy] = useState<SortBy>('date')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const importRef = useRef<HTMLInputElement>(null)

  const sortedEntries = useMemo(() => {
    const entries = [...data.tracker]
    entries.sort((a, b) => {
      if (sortBy === 'company') {
        return a.firma.localeCompare(b.firma, 'de', { sensitivity: 'base' })
      }
      if (sortBy === 'status') {
        return (
          APPLICATION_STATUSES.indexOf(a.status) - APPLICATION_STATUSES.indexOf(b.status)
        )
      }
      return (b.datum || '').localeCompare(a.datum || '')
    })
    return entries
  }, [data.tracker, sortBy])

  const updateEntry = (id: string, patch: Partial<TrackerEntry>) => {
    setData((current) => ({
      ...current,
      tracker: current.tracker.map((entry) =>
        entry.id === id ? { ...entry, ...patch } : entry,
      ),
    }))
  }

  const deleteEntry = (id: string) => {
    if (!window.confirm(t('tracker.confirmDelete'))) return
    setData((current) => ({
      ...current,
      tracker: current.tracker.filter((entry) => entry.id !== id),
    }))
  }

  const addEntry = () => {
    const entry: TrackerEntry = {
      id: newId(),
      firma: '',
      beruf: '',
      datum: toLocalIsoDate(),
      status: 'Geplant',
      link: '',
      notes: '',
      createdAt: new Date().toISOString(),
    }
    setData((current) => ({ ...current, tracker: [entry, ...current.tracker] }))
  }

  const exportCsv = () => {
    const csv = trackerToCsv(sortedEntries)
    const lastName = sanitizeFilename(getLastName(data.profile.fullName), 'Bewerbungen')
    downloadText(csv, `Bewerbungen_${lastName}.csv`, 'text/csv;charset=utf-8')
    setStatus(t('common.success'))
  }

  const exportBackup = () => {
    setError('')
    const backup = buildBackup(data)
    downloadText(
      JSON.stringify(backup, null, 2),
      `Bewerbungshelfer_Backup_${toLocalIsoDate()}.json`,
      'application/json',
    )
    setStatus(t('common.success'))
  }

  const importBackup = async (file: File | undefined) => {
    setError('')
    setStatus('')
    if (!file) return
    try {
      const text = await file.text()
      const imported = parseBackup(text)
      setData(imported)
      setStatus(t('backup.importSuccess'))
    } catch {
      setError(t('backup.importError'))
    }
  }

  const deleteAll = () => {
    if (!window.confirm(t('backup.deleteConfirm'))) return
    resetAll()
    setStatus(t('backup.deleted'))
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('tracker.title')}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('tracker.intro')}</p>
      </div>

      <div className="card space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[160px]">
            <label className="label" htmlFor="tracker-sort">
              {t('tracker.sortBy')}
            </label>
            <select
              id="tracker-sort"
              className="input"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SortBy)}
            >
              <option value="date">{t('tracker.sortDate')}</option>
              <option value="company">{t('tracker.sortCompany')}</option>
              <option value="status">{t('tracker.sortStatus')}</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={addEntry}>
              {t('tracker.addManually')}
            </button>
            <button type="button" className="btn-secondary" onClick={exportCsv} disabled={data.tracker.length === 0}>
              {t('tracker.exportCsv')}
            </button>
          </div>
        </div>

        {status && <Notice tone="success">{status}</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
      </div>

      {sortedEntries.length === 0 ? (
        <div className="card">
          <p className="hint">{t('tracker.empty')}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {sortedEntries.map((entry) => (
            <li key={entry.id} className="card space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="lg:col-span-2">
                  <label className="label" htmlFor={`${entry.id}-company`}>
                    {t('tracker.company')}
                  </label>
                  <input
                    id={`${entry.id}-company`}
                    className="input"
                    value={entry.firma}
                    onChange={(event) => updateEntry(entry.id, { firma: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor={`${entry.id}-role`}>
                    {t('tracker.role')}
                  </label>
                  <input
                    id={`${entry.id}-role`}
                    className="input"
                    value={entry.beruf}
                    onChange={(event) => updateEntry(entry.id, { beruf: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor={`${entry.id}-date`}>
                    {t('tracker.date')}
                  </label>
                  <input
                    id={`${entry.id}-date`}
                    type="date"
                    className="input"
                    value={entry.datum}
                    onChange={(event) => updateEntry(entry.id, { datum: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor={`${entry.id}-status`}>
                    {t('tracker.status')}
                  </label>
                  <select
                    id={`${entry.id}-status`}
                    className="input"
                    value={entry.status}
                    onChange={(event) =>
                      updateEntry(entry.id, { status: event.target.value as ApplicationStatus })
                    }
                  >
                    {APPLICATION_STATUSES.map((option) => (
                      <option key={option} value={option}>
                        {t(`status.${option.toLowerCase()}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor={`${entry.id}-link`}>
                    {t('tracker.link')}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id={`${entry.id}-link`}
                      className="input"
                      inputMode="url"
                      value={entry.link}
                      placeholder={t('tracker.linkPlaceholder')}
                      onChange={(event) => updateEntry(entry.id, { link: event.target.value })}
                    />
                    {/^https?:\/\//i.test(entry.link) && (
                      <a
                        href={entry.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary shrink-0 px-3"
                        aria-label={t('common.openSource')}
                        title={t('common.openSource')}
                      >
                        ↗
                      </a>
                    )}
                  </div>
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="label" htmlFor={`${entry.id}-notes`}>
                    {t('tracker.notes')}
                  </label>
                  <textarea
                    id={`${entry.id}-notes`}
                    className="input min-h-[70px] resize-y"
                    value={entry.notes}
                    placeholder={t('tracker.notesPlaceholder')}
                    onChange={(event) => updateEntry(entry.id, { notes: event.target.value })}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  className="btn-danger min-h-[40px] px-3 py-1.5 text-sm"
                  onClick={() => deleteEntry(entry.id)}
                >
                  {t('tracker.delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="card space-y-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('backup.title')}</h2>
        <p className="hint">{t('backup.intro')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={exportBackup}>
            {t('backup.export')}
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              void importBackup(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          <button type="button" className="btn-secondary" onClick={() => importRef.current?.click()}>
            {t('backup.import')}
          </button>
          <button type="button" className="btn-danger" onClick={deleteAll}>
            {t('backup.deleteAll')}
          </button>
        </div>
        <p className="hint">{t('backup.importHint')}</p>
      </div>
    </div>
  )
}
