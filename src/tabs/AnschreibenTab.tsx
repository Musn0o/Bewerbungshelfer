import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import JSZip from 'jszip'
import { CopyButton } from '../components/CopyButton'
import { HowItWorks } from '../components/HowItWorks'
import { Notice, Spinner } from '../components/Notice'
import { StepIndicator } from '../components/StepIndicator'
import { downloadBlob, downloadBytes } from '../lib/download'
import { generateLetterPdf, type LetterResult } from '../lib/letterPdf'
import { parseCompanies } from '../lib/parser'
import { findMissingPlaceholders, PLACEHOLDERS } from '../lib/placeholders'
import { buildMasterPrompt, buildResearchPrompt } from '../lib/prompts'
import {
  MAX_RESEARCH_COMPANIES,
  RESEARCH_BATCH_SIZE,
  mergeCompanyResults,
  normalizedCompanyName,
  splitResearchBatches,
} from '../lib/research'
import { buildLetterFilename, sanitizeFilename } from '../lib/sanitize'
import { toLocalIsoDate } from '../lib/date'
import {
  type CompanyData,
  type Profile,
  type TrackerEntry,
  emptyCompany,
  getLastName,
  newId,
} from '../lib/types'
import { useAppData } from '../state/AppDataContext'

const PdfPreview = lazy(() =>
  import('../components/PdfPreview').then((module) => ({ default: module.PdfPreview })),
)

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('read error'))
    reader.readAsDataURL(file)
  })
}

export function AnschreibenTab() {
  const { t } = useTranslation()
  const { data, setData, update } = useAppData()
  const [step, setStep] = useState(0)
  const [researchInput, setResearchInput] = useState('')
  const [batchIndex, setBatchIndex] = useState(0)
  const [aiOutput, setAiOutput] = useState('')
  const [parseCount, setParseCount] = useState<number | null>(null)
  const [parseError, setParseError] = useState('')
  const [parseNote, setParseNote] = useState('')
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('')
  const [preview, setPreview] = useState<LetterResult | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [busy, setBusy] = useState<'one' | 'all' | 'preview' | null>(null)
  const [busyCompanyId, setBusyCompanyId] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [signatureError, setSignatureError] = useState('')

  const missingPlaceholders = useMemo(
    () => findMissingPlaceholders(data.masterLetter),
    [data.masterLetter],
  )
  const masterReady = data.masterLetter.trim().length > 0 && missingPlaceholders.length === 0
  const targetJob = data.profile.targetJob.trim()

  const withTargetJob = (company: CompanyData): CompanyData => {
    if (!targetJob || company.ausbildungsberuf.trim()) return company
    return { ...company, ausbildungsberuf: targetJob }
  }

  const researchLines = useMemo(
    () => researchInput.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
    [researchInput],
  )
  const researchBatches = useMemo(() => splitResearchBatches(researchLines), [researchLines])
  const totalBatches = researchBatches.length
  const activeBatchIndex = Math.min(batchIndex, Math.max(totalBatches - 1, 0))
  const activeBatch = researchBatches[activeBatchIndex] ?? []
  const researchValid =
    researchLines.length >= 1 && researchLines.length <= MAX_RESEARCH_COMPANIES

  useEffect(() => {
    if (totalBatches === 0 && batchIndex !== 0) {
      setBatchIndex(0)
      return
    }
    if (totalBatches > 0 && batchIndex >= totalBatches) {
      setBatchIndex(totalBatches - 1)
    }
  }, [batchIndex, totalBatches])

  const appliedCompanyNames = useMemo(
    () =>
      new Set(
        data.tracker
          .map((entry) => normalizedCompanyName(entry.firma))
          .filter(Boolean),
      ),
    [data.tracker],
  )

  const selectedCompany = useMemo(() => {
    return (
      data.companies.find((company) => company.id === selectedCompanyId) ??
      data.companies[0] ??
      null
    )
  }, [data.companies, selectedCompanyId])

  useEffect(() => {
    if (data.companies.length === 0) {
      setSelectedCompanyId('')
      return
    }
    if (!data.companies.some((company) => company.id === selectedCompanyId)) {
      setSelectedCompanyId(data.companies[0].id)
    }
  }, [data.companies, selectedCompanyId])

  useEffect(() => {
    if (step !== 2 || !selectedCompany || !masterReady) {
      setPreview(null)
      setPreviewLoading(false)
      setPreviewError('')
      return
    }
    let cancelled = false
    setPreviewLoading(true)
    setPreviewError('')
    const timer = window.setTimeout(() => {
      generateLetterPdf({
        profile: data.profile,
        company: withTargetJob(selectedCompany),
        masterLetter: data.masterLetter,
        anlagen: data.letter.anlagen,
        signatureDataUrl: data.letter.signatureDataUrl,
        senderAlign: data.letter.senderAlign,
      })
        .then((result) => {
          if (!cancelled) {
            setPreview(result)
            setPreviewLoading(false)
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPreview(null)
            setPreviewError(t('generate.noPdfPreview'))
            setPreviewLoading(false)
          }
        })
    }, 350)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [
    step,
    selectedCompany,
    masterReady,
    data.profile,
    data.masterLetter,
    data.letter.anlagen,
    data.letter.signatureDataUrl,
    data.letter.senderAlign,
    targetJob,
    t,
  ])

  const setProfile = (patch: Partial<Profile>) => {
    update({ profile: { ...data.profile, ...patch } })
  }

  const updateCompany = (id: string, patch: Partial<CompanyData>) => {
    setData((current) => ({
      ...current,
      companies: current.companies.map((company) =>
        company.id === id ? { ...company, ...patch } : company,
      ),
    }))
  }

  const removeCompany = (id: string) => {
    if (!window.confirm(t('company.confirmDelete'))) return
    setData((current) => ({
      ...current,
      companies: current.companies.filter((company) => company.id !== id),
    }))
  }

  const addBlankCompany = () => {
    if (data.companies.length >= MAX_RESEARCH_COMPANIES) return
    const company = { ...emptyCompany(), ausbildungsberuf: targetJob }
    setData((current) => ({ ...current, companies: [...current.companies, company] }))
    setSelectedCompanyId(company.id)
    setStep(1)
  }

  const handleParse = () => {
    setParseError('')
    setParseNote('')
    setParseCount(null)
    const result = parseCompanies(aiOutput)
    if (result.companies.length === 0) {
      setParseError(t('research.parseError'))
      return
    }
    const expectedCount = activeBatch.length
    const incoming =
      expectedCount > 0 ? result.companies.slice(0, expectedCount) : result.companies
    const companies = incoming.map((company) =>
      targetJob && !company.ausbildungsberuf.trim()
        ? { ...company, ausbildungsberuf: targetJob }
        : company,
    )
    const merged = mergeCompanyResults(data.companies, companies, MAX_RESEARCH_COMPANIES)
    if (merged.added === 0) {
      setParseError(t('research.parsedNone'))
      return
    }
    setData((current) => ({ ...current, companies: merged.companies }))
    const firstAdded = merged.companies[data.companies.length]
    if (firstAdded) setSelectedCompanyId(firstAdded.id)
    setParseCount(merged.added)
    const notes: string[] = []
    if (expectedCount > 0 && result.companies.length !== expectedCount) {
      notes.push(
        t('research.batchCountMismatch', {
          expected: expectedCount,
          received: result.companies.length,
        }),
      )
    }
    if (merged.skipped > 0) {
      notes.push(t('research.parsedSkipped', { count: merged.skipped }))
    }
    if (notes.length > 0) setParseNote(notes.join(' '))
    const countMatches = expectedCount === 0 || result.companies.length === expectedCount
    if (countMatches && activeBatchIndex < totalBatches - 1) {
      setBatchIndex(activeBatchIndex + 1)
      setAiOutput('')
    }
  }

  const selectBatch = (index: number) => {
    setBatchIndex(index)
    setAiOutput('')
    setParseCount(null)
    setParseError('')
    setParseNote('')
  }

  const handleSignature = async (file: File | undefined) => {
    setSignatureError('')
    if (!file) return
    if (file.size > 1_000_000 || !/^image\/(png|jpe?g)$/i.test(file.type)) {
      setSignatureError(t('generate.signatureTooLarge'))
      return
    }
    try {
      const dataUrl = await readFileAsDataUrl(file)
      setData((current) => ({
        ...current,
        letter: { ...current.letter, signatureDataUrl: dataUrl },
      }))
    } catch {
      setSignatureError(t('common.unknownError'))
    }
  }

  const addToTracker = (company: CompanyData) => {
    setData((current) => {
      const exists = current.tracker.some(
        (entry) =>
          entry.firma.trim().toLowerCase() === company.firma.trim().toLowerCase() &&
          entry.beruf.trim().toLowerCase() === company.ausbildungsberuf.trim().toLowerCase(),
      )
      if (exists) return current
      const entry: TrackerEntry = {
        id: newId(),
        firma: company.firma,
        beruf: company.ausbildungsberuf,
        datum: toLocalIsoDate(),
        status: 'Geplant',
        link: company.quelle,
        notes: '',
        createdAt: new Date().toISOString(),
      }
      return { ...current, tracker: [entry, ...current.tracker] }
    })
  }

  const buildLetterArgs = (company: CompanyData) => ({
    profile: data.profile,
    company: withTargetJob(company),
    masterLetter: data.masterLetter,
    anlagen: data.letter.anlagen,
    signatureDataUrl: data.letter.signatureDataUrl,
    senderAlign: data.letter.senderAlign,
  })

  const handleGenerateOne = async (company: CompanyData) => {
    setBusy('one')
    setBusyCompanyId(company.id)
    setError('')
    setStatus('')
    try {
      const effectiveCompany = withTargetJob(company)
      const result = await generateLetterPdf(buildLetterArgs(effectiveCompany))
      const filename = buildLetterFilename(getLastName(data.profile.fullName), company.firma)
      downloadBytes(result.bytes, filename)
      addToTracker(effectiveCompany)
      setStatus(t('generate.created'))
    } catch {
      setError(t('common.unknownError'))
    } finally {
      setBusy(null)
      setBusyCompanyId(null)
    }
  }

  const handleGenerateAll = async () => {
    if (data.companies.length === 0) return
    setBusy('all')
    setError('')
    setStatus('')
    try {
      const zip = new JSZip()
      const used = new Set<string>()
      let count = 0
      for (const company of data.companies) {
        const effectiveCompany = withTargetJob(company)
        const result = await generateLetterPdf(buildLetterArgs(effectiveCompany))
        let filename = buildLetterFilename(getLastName(data.profile.fullName), company.firma)
        if (used.has(filename)) {
          filename = filename.replace(/\.pdf$/i, `_${count + 1}.pdf`)
        }
        used.add(filename)
        zip.file(filename, result.bytes)
        addToTracker(effectiveCompany)
        count += 1
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      const lastName = sanitizeFilename(getLastName(data.profile.fullName), 'Nachname')
      downloadBlob(blob, `Anschreiben_${lastName}.zip`)
      setStatus(t('generate.zipCreated', { count }))
    } catch {
      setError(t('common.unknownError'))
    } finally {
      setBusy(null)
    }
  }

  const stepLabels = [t('steps.profile'), t('steps.research'), t('steps.generate')]

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('nav.anschreiben')}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('app.tagline')}</p>
      </div>

      <HowItWorks />
      <StepIndicator steps={stepLabels} current={step} onSelect={setStep} />

      {step === 0 && (
        <section className="space-y-4" aria-labelledby="profile-heading">
          <div className="card space-y-4">
            <div>
              <h2 id="profile-heading" className="text-lg font-semibold text-slate-900 dark:text-white">
                {t('profile.title')}
              </h2>
              <p className="hint mt-1">{t('profile.intro')}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="profile-name">
                  {t('profile.fullName')}
                </label>
                <input
                  id="profile-name"
                  className="input"
                  autoComplete="name"
                  value={data.profile.fullName}
                  onChange={(event) => setProfile({ fullName: event.target.value })}
                  placeholder={t('profile.fullNamePlaceholder')}
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-street">
                  {t('profile.street')}
                </label>
                <input
                  id="profile-street"
                  className="input"
                  autoComplete="street-address"
                  value={data.profile.street}
                  onChange={(event) => setProfile({ street: event.target.value })}
                  placeholder={t('profile.streetPlaceholder')}
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-plz">
                  {t('profile.plzCity')}
                </label>
                <input
                  id="profile-plz"
                  className="input"
                  autoComplete="postal-code"
                  value={data.profile.plzCity}
                  onChange={(event) => setProfile({ plzCity: event.target.value })}
                  placeholder={t('profile.plzCityPlaceholder')}
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-phone">
                  {t('profile.phone')} <span className="font-normal">({t('common.optional')})</span>
                </label>
                <input
                  id="profile-phone"
                  className="input"
                  inputMode="tel"
                  autoComplete="tel"
                  value={data.profile.phone}
                  onChange={(event) => setProfile({ phone: event.target.value })}
                  placeholder={t('profile.phonePlaceholder')}
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-email">
                  {t('profile.email')}
                </label>
                <input
                  id="profile-email"
                  className="input"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={data.profile.email}
                  onChange={(event) => setProfile({ email: event.target.value })}
                  placeholder={t('profile.emailPlaceholder')}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="profile-target-job">
                  {t('profile.targetJob')}{' '}
                  <span className="font-normal">({t('common.optional')})</span>
                </label>
                <input
                  id="profile-target-job"
                  className="input"
                  value={data.profile.targetJob}
                  onChange={(event) => setProfile({ targetJob: event.target.value })}
                  placeholder={t('profile.targetJobPlaceholder')}
                />
                <p className="hint mt-1">{t('profile.targetJobHint')}</p>
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="profile-ort">
                  {t('profile.ort')} <span className="font-normal">({t('common.optional')})</span>
                </label>
                <input
                  id="profile-ort"
                  className="input"
                  value={data.profile.ort}
                  onChange={(event) => setProfile({ ort: event.target.value })}
                  placeholder={t('profile.ortPlaceholder')}
                />
                <p className="hint mt-1">{t('profile.ortHint')}</p>
              </div>
            </div>
          </div>

          <div className="card space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('master.title')}</h2>
              <p className="hint mt-1">{t('master.intro')}</p>
            </div>
            <CopyButton
              text={buildMasterPrompt(data.profile)}
              label={t('master.copyPrompt')}
              className="btn-primary w-full sm:w-auto"
            />
            <p className="hint">{t('master.promptHint')}</p>

            <div>
              <label className="label" htmlFor="master-letter">
                {t('master.pasteLabel')}
              </label>
              <textarea
                id="master-letter"
                className="input min-h-[220px] resize-y font-mono text-sm leading-relaxed"
                value={data.masterLetter}
                onChange={(event) => update({ masterLetter: event.target.value })}
                placeholder={t('master.pastePlaceholder')}
              />
              <p className="hint mt-1">{t('master.tip')}</p>
            </div>

            {data.masterLetter.trim().length === 0 ? (
              <Notice tone="info">{t('master.noLetter')}</Notice>
            ) : missingPlaceholders.length === 0 ? (
              <Notice tone="success">{t('master.ok')}</Notice>
            ) : (
              <Notice tone="danger">
                <p className="font-semibold">{t('master.missing')}</p>
                <ul className="mt-1 flex flex-wrap gap-1">
                  {missingPlaceholders.map((placeholder) => (
                    <li key={placeholder} className="badge badge-danger font-mono">
                      {placeholder}
                    </li>
                  ))}
                </ul>
              </Notice>
            )}

            <div className="flex flex-wrap gap-1">
              {PLACEHOLDERS.map((placeholder) => {
                const missing = missingPlaceholders.includes(placeholder)
                return (
                  <span
                    key={placeholder}
                    className={`badge font-mono ${missing ? 'badge-danger' : 'badge-ok'}`}
                  >
                    {placeholder}
                  </span>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="button" className="btn-primary" onClick={() => setStep(1)}>
              {t('common.next')}
            </button>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="space-y-4" aria-labelledby="research-heading">
          <div className="card space-y-4">
            <div>
              <h2 id="research-heading" className="text-lg font-semibold text-slate-900 dark:text-white">
                {t('research.title')}
              </h2>
              <p className="hint mt-1">
                {t('research.intro', {
                  max: MAX_RESEARCH_COMPANIES,
                  batch: RESEARCH_BATCH_SIZE,
                })}
              </p>
              {targetJob && (
                <p className="mt-2">
                  <span className="badge badge-ok">
                    {t('research.targetJobHint', { job: targetJob })}
                  </span>
                </p>
              )}
            </div>

            <div>
              <label className="label" htmlFor="research-input">
                {t('research.title')} ({researchLines.length}/{MAX_RESEARCH_COMPANIES})
              </label>
              <textarea
                id="research-input"
                className="input min-h-[120px] resize-y"
                value={researchInput}
                onChange={(event) => {
                  setResearchInput(event.target.value)
                  setParseCount(null)
                  setParseError('')
                  setParseNote('')
                }}
                placeholder={t('research.placeholder')}
              />
              {researchLines.length > MAX_RESEARCH_COMPANIES && (
                <p className="mt-1 text-sm font-medium text-red-700 dark:text-red-300">
                  {t('research.tooMany', { max: MAX_RESEARCH_COMPANIES })}
                </p>
              )}
              {researchLines.length === 0 && (
                <p className="hint mt-1">{t('research.empty')}</p>
              )}
            </div>

            {totalBatches > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge badge-ok">
                    {t('research.batchProgress', {
                      current: activeBatchIndex + 1,
                      total: totalBatches,
                    })}
                  </span>
                  {totalBatches > 1 && (
                    <>
                      <button
                        type="button"
                        className="btn-secondary min-h-[36px] px-3 py-1.5 text-sm"
                        onClick={() => selectBatch(Math.max(activeBatchIndex - 1, 0))}
                        disabled={activeBatchIndex === 0}
                      >
                        {t('research.previousBatch')}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary min-h-[36px] px-3 py-1.5 text-sm"
                        onClick={() => selectBatch(Math.min(activeBatchIndex + 1, totalBatches - 1))}
                        disabled={activeBatchIndex >= totalBatches - 1}
                      >
                        {t('research.nextBatch')}
                      </button>
                    </>
                  )}
                </div>
                {totalBatches > 1 && (
                  <p className="hint">{t('research.batchHint', { size: RESEARCH_BATCH_SIZE })}</p>
                )}
              </div>
            )}

            <CopyButton
              text={buildResearchPrompt(activeBatch, targetJob, {
                index: activeBatchIndex + 1,
                total: totalBatches,
              })}
              label={
                totalBatches > 1
                  ? t('research.copyBatchPrompt', {
                      current: activeBatchIndex + 1,
                      total: totalBatches,
                    })
                  : t('research.copyPrompt')
              }
              className="btn-primary w-full sm:w-auto"
              disabled={!researchValid}
            />

            <div>
              <label className="label" htmlFor="research-output">
                {t('research.pasteLabel')}
              </label>
              <textarea
                id="research-output"
                className="input min-h-[180px] resize-y font-mono text-sm leading-relaxed"
                value={aiOutput}
                onChange={(event) => setAiOutput(event.target.value)}
                placeholder={t('research.pastePlaceholder')}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={handleParse}
                disabled={!aiOutput.trim()}
              >
                {t('research.parse')}
              </button>
              {parseCount !== null && (
                <span className="badge badge-ok">{t('research.parsed', { count: parseCount })}</span>
              )}
            </div>
            {parseError && <Notice tone="danger">{parseError}</Notice>}
            {parseNote && <Notice tone="warn">{parseNote}</Notice>}

            <Notice tone="warn">{t('research.warning')}</Notice>
          </div>

          <div className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {t('research.cardsTitle')} ({data.companies.length}/{MAX_RESEARCH_COMPANIES})
                </h3>
                <p className="hint mt-1">{t('research.cardsIntro')}</p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={addBlankCompany}
                disabled={data.companies.length >= MAX_RESEARCH_COMPANIES}
              >
                {t('common.add')}
              </button>
            </div>

          {data.companies.length === 0 ? (
              <p className="hint">{t('research.pastePlaceholder')}</p>
            ) : (
              <div className="space-y-3">
                {data.companies.map((company, index) => (
                  <CompanyCard
                    key={company.id}
                    company={company}
                    open={index === 0}
                    alreadyApplied={appliedCompanyNames.has(normalizedCompanyName(company.firma))}
                    onChange={(patch) => updateCompany(company.id, patch)}
                    onDelete={() => removeCompany(company.id)}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-between gap-3">
            <button type="button" className="btn-secondary" onClick={() => setStep(0)}>
              {t('common.back')}
            </button>
            <button type="button" className="btn-primary" onClick={() => setStep(2)}>
              {t('common.next')}
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4" aria-labelledby="generate-heading">
          <div className="card space-y-4">
            <div>
              <h2 id="generate-heading" className="text-lg font-semibold text-slate-900 dark:text-white">
                {t('generate.title')}
              </h2>
              <p className="hint mt-1">{t('generate.intro')}</p>
            </div>

            <div>
              <label className="label" htmlFor="anlagen">
                {t('generate.anlagen')}
              </label>
              <input
                id="anlagen"
                className="input"
                value={data.letter.anlagen}
                onChange={(event) =>
                  setData((current) => ({
                    ...current,
                    letter: { ...current.letter, anlagen: event.target.value },
                  }))
                }
                placeholder={t('generate.anlagenDefault')}
              />
            </div>

            <div>
              <label className="label" htmlFor="sender-align">
                {t('generate.senderAlign')}
              </label>
              <select
                id="sender-align"
                className="input"
                value={data.letter.senderAlign}
                onChange={(event) =>
                  setData((current) => ({
                    ...current,
                    letter: {
                      ...current.letter,
                      senderAlign: event.target.value === 'right' ? 'right' : 'left',
                    },
                  }))
                }
              >
                <option value="left">{t('generate.senderLeft')}</option>
                <option value="right">{t('generate.senderRight')}</option>
              </select>
              <p className="hint mt-1">{t('generate.senderAlignHint')}</p>
            </div>

            <div>
              <label className="label" htmlFor="signature">
                {t('generate.signature')}
              </label>
              <input
                id="signature"
                type="file"
                accept="image/png,image/jpeg"
                className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-700 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-brand-800 dark:text-slate-200 dark:file:bg-brand-600"
                onChange={(event) => void handleSignature(event.target.files?.[0])}
              />
              <p className="hint mt-1">{t('generate.signatureHint')}</p>
              {signatureError && (
                <p className="mt-1 text-sm font-medium text-red-700 dark:text-red-300">{signatureError}</p>
              )}
              {data.letter.signatureDataUrl && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <img
                    src={data.letter.signatureDataUrl}
                    alt={t('generate.signatureAlt')}
                    className="h-16 rounded border border-slate-200 bg-white p-1 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() =>
                      setData((current) => ({
                        ...current,
                        letter: { ...current.letter, signatureDataUrl: '' },
                      }))
                    }
                  >
                    {t('generate.signatureRemove')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {(!data.profile.fullName.trim() ||
            !data.profile.street.trim() ||
            !data.profile.plzCity.trim()) && (
            <Notice tone="warn">{t('generate.profileIncomplete')}</Notice>
          )}

          {data.companies.length === 0 ? (
            <div className="card space-y-3">
              <Notice tone="warn">{t('generate.noCompanies')}</Notice>
              <button type="button" className="btn-secondary" onClick={() => setStep(1)}>
                {t('common.back')}
              </button>
            </div>
          ) : (
            <>
              {!masterReady && (
                <Notice tone="warn">
                  {t('master.missing')}{' '}
                  {missingPlaceholders.map((placeholder) => (
                    <span key={placeholder} className="badge badge-danger mx-0.5 font-mono">
                      {placeholder}
                    </span>
                  ))}
                  <button type="button" className="btn-ghost ml-2 min-h-0 px-1 py-0" onClick={() => setStep(0)}>
                    {t('common.back')}
                  </button>
                </Notice>
              )}

              <div className="card space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label className="label" htmlFor="company-select">
                      {t('generate.chooseCompany')}
                    </label>
                    <select
                      id="company-select"
                      className="input"
                      value={selectedCompany?.id ?? ''}
                      onChange={(event) => setSelectedCompanyId(event.target.value)}
                    >
                      {data.companies.map((company) => (
                        <option key={company.id} value={company.id}>
                          {company.firma || t('company.fieldEmpty')}
                          {company.plzOrt ? ` – ${company.plzOrt}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={!selectedCompany || !masterReady || busy !== null}
                      onClick={() => selectedCompany && void handleGenerateOne(selectedCompany)}
                    >
                      {busy === 'one' ? <Spinner /> : null}
                      {t('generate.generateOne')}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={!masterReady || busy !== null || data.companies.length === 0}
                      onClick={() => void handleGenerateAll()}
                    >
                      {busy === 'all' ? <Spinner /> : null}
                      {t('generate.generateAll')}
                    </button>
                  </div>
                </div>

                {preview?.overflowed && <Notice tone="warn">{t('generate.pageOverflow')}</Notice>}
                <Suspense
                  fallback={
                    <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                      <Spinner className="h-6 w-6" />
                    </div>
                  }
                >
                  <PdfPreview bytes={preview?.bytes ?? null} loading={previewLoading} error={previewError} />
                </Suspense>
              </div>

              <div className="card space-y-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {t('generate.generateAll')}
                </h3>
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.companies.map((company) => (
                    <li key={company.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-white">
                          {company.firma || t('company.fieldEmpty')}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {company.ausbildungsberuf || '—'}
                          {company.plzOrt ? ` · ${company.plzOrt}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-secondary min-h-[40px] px-3 py-1.5 text-sm"
                        disabled={!masterReady || busy !== null}
                        onClick={() => void handleGenerateOne(company)}
                      >
                        {busyCompanyId === company.id ? <Spinner /> : null}
                        {t('generate.generateOne')}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {status && (
            <Notice tone="success">
              <span role="status">{status}</span>
            </Notice>
          )}
          {error && <Notice tone="danger">{error}</Notice>}

          <div className="flex justify-between gap-3">
            <button type="button" className="btn-secondary" onClick={() => setStep(1)}>
              {t('common.back')}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

interface CompanyCardProps {
  company: CompanyData
  open: boolean
  alreadyApplied: boolean
  onChange: (patch: Partial<CompanyData>) => void
  onDelete: () => void
}

function CompanyCard({ company, open, alreadyApplied, onChange, onDelete }: CompanyCardProps) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(open)
  const noContact = !company.ansprechpartner.trim()
  const noSource = !/^https?:\/\//i.test(company.quelle.trim())
  const availability = company.ausbildungVerfuegbar
  const hasWarnings = availability !== 'JA' || noContact || noSource || alreadyApplied

  return (
    <details
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
      className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/60"
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 rounded-xl px-3 py-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-slate-900 dark:text-white">
            {company.firma || t('company.fieldEmpty')}
          </span>
          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
            {[company.plzOrt, company.ausbildungsberuf].filter(Boolean).join(' · ') ||
              t('company.openCard')}
          </span>
        </span>
        <span className="flex flex-wrap gap-1">
          {availability === 'NEIN' && <span className="badge badge-danger">{t('company.badgeUnavailable')}</span>}
          {(availability === 'UNKLAR' || availability === '') && (
            <span className="badge badge-warn">{t('company.badgeUnclear')}</span>
          )}
          {noContact && <span className="badge badge-warn">{t('company.badgeNoContact')}</span>}
          {noSource && <span className="badge badge-warn">{t('company.badgeNoSource')}</span>}
          {alreadyApplied && (
            <span className="badge badge-warn">{t('company.badgeAlreadyApplied')}</span>
          )}
          {availability === 'JA' && !noContact && !noSource && !alreadyApplied && (
            <span className="badge badge-ok">✓</span>
          )}
        </span>
      </summary>

      <div className="space-y-3 border-t border-slate-200 px-3 pb-3 pt-3 dark:border-slate-700">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor={`${company.id}-firma`}>
              {t('company.firma')}
            </label>
            <input
              id={`${company.id}-firma`}
              className="input"
              value={company.firma}
              onChange={(event) => onChange({ firma: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${company.id}-strasse`}>
              {t('company.strasse')}
            </label>
            <input
              id={`${company.id}-strasse`}
              className="input"
              value={company.strasse}
              onChange={(event) => onChange({ strasse: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${company.id}-plzort`}>
              {t('company.plzOrt')}
            </label>
            <input
              id={`${company.id}-plzort`}
              className="input"
              value={company.plzOrt}
              onChange={(event) => onChange({ plzOrt: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${company.id}-contact`}>
              {t('company.ansprechpartner')}
            </label>
            <input
              id={`${company.id}-contact`}
              className="input"
              value={company.ansprechpartner}
              onChange={(event) => onChange({ ansprechpartner: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${company.id}-anrede`}>
              {t('company.anrede')}
            </label>
            <input
              id={`${company.id}-anrede`}
              className="input"
              value={company.anrede}
              placeholder={t('company.anredeGeneric')}
              onChange={(event) => onChange({ anrede: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${company.id}-beruf`}>
              {t('company.ausbildungsberuf')}
            </label>
            <input
              id={`${company.id}-beruf`}
              className="input"
              value={company.ausbildungsberuf}
              onChange={(event) => onChange({ ausbildungsberuf: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${company.id}-beginn`}>
              {t('company.beginn')}
            </label>
            <input
              id={`${company.id}-beginn`}
              className="input"
              value={company.beginn}
              onChange={(event) => onChange({ beginn: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${company.id}-frist`}>
              {t('company.bewerbungsfrist')}
            </label>
            <input
              id={`${company.id}-frist`}
              className="input"
              value={company.bewerbungsfrist}
              onChange={(event) => onChange({ bewerbungsfrist: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${company.id}-verfuegbar`}>
              {t('company.verfuegbar')}
            </label>
            <select
              id={`${company.id}-verfuegbar`}
              className="input"
              value={company.ausbildungVerfuegbar}
              onChange={(event) =>
                onChange({
                  ausbildungVerfuegbar: event.target.value as CompanyData['ausbildungVerfuegbar'],
                })
              }
            >
              <option value="">{t('common.unknown')}</option>
              <option value="JA">{t('common.yes')}</option>
              <option value="NEIN">{t('common.no')}</option>
              <option value="UNKLAR">{t('company.unclear')}</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor={`${company.id}-satz`}>
              {t('company.persoenlicherSatz')}
            </label>
            <textarea
              id={`${company.id}-satz`}
              className="input min-h-[80px] resize-y"
              value={company.persoenlicherSatz}
              onChange={(event) => onChange({ persoenlicherSatz: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor={`${company.id}-quelle`}>
              {t('company.quelle')}
            </label>
            <input
              id={`${company.id}-quelle`}
              className="input"
              inputMode="url"
              value={company.quelle}
              onChange={(event) => onChange({ quelle: event.target.value })}
            />
            {noSource ? (
              <p className="mt-1 text-sm font-medium text-amber-700 dark:text-amber-300">
                {t('research.noSource')}
              </p>
            ) : (
              <a
                href={company.quelle}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-sm font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-300"
              >
                {t('common.openSource')} ↗
              </a>
            )}
            <p className="hint mt-1">{t('common.verify')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`badge ${hasWarnings ? 'badge-warn' : 'badge-ok'}`}>
            {hasWarnings ? t('common.verify') : t('common.success')}
          </span>
          <button type="button" className="btn-danger min-h-[40px] px-3 py-1.5 text-sm" onClick={onDelete}>
            {t('company.delete')}
          </button>
        </div>
      </div>
    </details>
  )
}
