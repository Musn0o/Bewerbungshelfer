import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import JSZip from 'jszip'
import { CopyButton } from '../components/CopyButton'
import { HowItWorks } from '../components/HowItWorks'
import { Notice, Spinner } from '../components/Notice'
import { PdfPreview } from '../components/PdfPreview'
import { PhotoCropper } from '../components/PhotoCropper'
import { StepIndicator } from '../components/StepIndicator'
import { compressPdfSmart } from '../lib/compress'
import { buildCvExtractPrompt, buildCvPolishPrompt } from '../lib/cvPrompts'
import { parseCvImport } from '../lib/cvParser'
import { generateCvPdf, type CvResult } from '../lib/cvPdf'
import { formatBytes, toLocalIsoDate } from '../lib/date'
import { downloadBlob, downloadBytes } from '../lib/download'
import { generateLetterPdf } from '../lib/letterPdf'
import {
  ImageError,
  isImageFile,
  isPdfFile,
  prepareImageFile,
} from '../lib/images'
import { MergeError, mergeSources, type MergeSource } from '../lib/pdfTools'
import { classifyPdfError, inspectPdf } from '../lib/pdfjs'
import {
  buildApplicationFilename,
  sanitizeFilename,
} from '../lib/sanitize'
import {
  type CompanyData,
  type CvData,
  type CvEducationEntry,
  type CvExperienceEntry,
  type CvLanguageEntry,
  type CvPersonal,
  type CvSkillEntry,
  type CvTemplate,
  type Profile,
  type TrackerEntry,
  emptyCvEducation,
  emptyCvExperience,
  emptyCvLanguage,
  emptyCvSkill,
  getFirstName,
  getLastName,
  newId,
} from '../lib/types'
import { useAppData } from '../state/AppDataContext'

const MAX_ATTACHMENT_SIZE = 100 * 1024 * 1024
type Target = 'original' | '5' | '2' | '1'

interface PackageAttachment {
  id: string
  file: File
  kind: 'pdf' | 'image'
  name: string
  size: number
  pageCount: number
  thumbnail: string
  imageBytes?: Uint8Array
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('read error'))
    reader.readAsDataURL(file)
  })
}

function monthScore(value: string): number {
  const clean = (value ?? '').trim()
  if (!clean) return 0
  if (/^(heute|aktuell|gegenwart|jetzt|present|current|ongoing)$/i.test(clean)) {
    return 999912
  }
  const monthYear = clean.match(/^(\d{1,2})[./-](\d{4})$/)
  if (monthYear) return Number(monthYear[2]) * 100 + Number(monthYear[1])
  const yearMonth = clean.match(/^(\d{4})[./-](\d{1,2})$/)
  if (yearMonth) return Number(yearMonth[1]) * 100 + Number(yearMonth[2])
  const year = clean.match(/(\d{4})/)
  return year ? Number(year[1]) * 100 : 0
}

function rangeInvalid(start: string, end: string): boolean {
  const from = monthScore(start)
  const to = monthScore(end)
  return from > 0 && to > 0 && from > to
}

function emptyEducation(entry: CvEducationEntry): boolean {
  return !entry.institution.trim() && !entry.degree.trim() && !entry.startDate.trim() && !entry.endDate.trim() && !entry.note.trim()
}

function emptyExperience(entry: CvExperienceEntry): boolean {
  return (
    !entry.employer.trim() &&
    !entry.role.trim() &&
    !entry.startDate.trim() &&
    !entry.endDate.trim() &&
    entry.bullets.every((bullet) => !bullet.trim())
  )
}

function moveItem<T>(items: T[], index: number, delta: number): T[] {
  const target = index + delta
  if (target < 0 || target >= items.length) return items
  const next = [...items]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

export function LebenslaufTab() {
  const { t } = useTranslation()
  const { data, setData } = useAppData()
  const [step, setStep] = useState(0)
  const [aiOutput, setAiOutput] = useState('')
  const [aiError, setAiError] = useState('')
  const [aiNote, setAiNote] = useState('')
  const [polishOutput, setPolishOutput] = useState('')
  const [polishError, setPolishError] = useState('')
  const [polishNote, setPolishNote] = useState('')
  const [signatureError, setSignatureError] = useState('')
  const [preview, setPreview] = useState<CvResult | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [packageBusy, setPackageBusy] = useState(false)
  const [packageProgress, setPackageProgress] = useState(0)
  const [packageStatus, setPackageStatus] = useState('')
  const [packageError, setPackageError] = useState('')
  const [attachments, setAttachments] = useState<PackageAttachment[]>([])
  const [attachmentError, setAttachmentError] = useState('')
  const [target, setTarget] = useState<Target>('original')
  const attachmentInputRef = useRef<HTMLInputElement>(null)

  const cv = data.cv
  const profile = data.profile

  const steps = [
    t('cv.steps.personal'),
    t('cv.steps.education'),
    t('cv.steps.experience'),
    t('cv.steps.skills'),
    t('cv.steps.preview'),
  ]

  const updateProfile = (patch: Partial<Profile>) => {
    setData((current) => ({ ...current, profile: { ...current.profile, ...patch } }))
  }

  const updateCv = (patch: Partial<CvData>) => {
    setData((current) => ({ ...current, cv: { ...current.cv, ...patch } }))
  }

  const updatePersonal = (patch: Partial<CvPersonal>) => {
    setData((current) => ({
      ...current,
      cv: { ...current.cv, personal: { ...current.cv.personal, ...patch } },
    }))
  }

  const updateEducation = (id: string, patch: Partial<CvEducationEntry>) => {
    setData((current) => ({
      ...current,
      cv: {
        ...current.cv,
        education: current.cv.education.map((entry) =>
          entry.id === id ? { ...entry, ...patch } : entry,
        ),
      },
    }))
  }

  const updateExperience = (id: string, patch: Partial<CvExperienceEntry>) => {
    setData((current) => ({
      ...current,
      cv: {
        ...current.cv,
        experience: current.cv.experience.map((entry) =>
          entry.id === id ? { ...entry, ...patch } : entry,
        ),
      },
    }))
  }

  const updateLanguage = (id: string, patch: Partial<CvLanguageEntry>) => {
    setData((current) => ({
      ...current,
      cv: {
        ...current.cv,
        languages: current.cv.languages.map((entry) =>
          entry.id === id ? { ...entry, ...patch } : entry,
        ),
      },
    }))
  }

  const updateSkill = (id: string, patch: Partial<CvSkillEntry>) => {
    setData((current) => ({
      ...current,
      cv: {
        ...current.cv,
        skills: current.cv.skills.map((entry) =>
          entry.id === id ? { ...entry, ...patch } : entry,
        ),
      },
    }))
  }

  useEffect(() => {
    if (step !== 4) {
      setPreview(null)
      setPreviewLoading(false)
      setPreviewError('')
      return
    }
    let cancelled = false
    setPreviewLoading(true)
    setPreviewError('')
    const timer = window.setTimeout(() => {
      generateCvPdf({ profile: data.profile, cv: data.cv })
        .then((result) => {
          if (!cancelled) {
            setPreview(result)
            setPreviewLoading(false)
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPreview(null)
            setPreviewError(t('cv.preview.error'))
            setPreviewLoading(false)
          }
        })
    }, 350)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [step, data.profile, data.cv, t])

  const handleAiImport = () => {
    setAiError('')
    setAiNote('')
    const result = parseCvImport(aiOutput)
    const parsed = result.parsed
    const hasData =
      Object.keys(parsed.profile).length > 0 ||
      parsed.education.length > 0 ||
      parsed.experience.length > 0 ||
      parsed.languages.length > 0 ||
      parsed.skills.length > 0 ||
      Boolean(parsed.personal.birthDate || parsed.personal.birthPlace || parsed.personal.nationality) ||
      Boolean(parsed.drivingLicense || parsed.otherSkills || parsed.interests)
    if (!hasData) {
      setAiError(t('cv.ai.none'))
      return
    }
    setData((current) => ({
      ...current,
      profile: { ...current.profile, ...parsed.profile },
      cv: {
        ...current.cv,
        personal: {
          ...current.cv.personal,
          birthDate: parsed.personal.birthDate || current.cv.personal.birthDate,
          birthPlace: parsed.personal.birthPlace || current.cv.personal.birthPlace,
          nationality: parsed.personal.nationality || current.cv.personal.nationality,
          country: parsed.personal.country || current.cv.personal.country,
        },
        education: parsed.education.length > 0 ? parsed.education : current.cv.education,
        experience: parsed.experience.length > 0 ? parsed.experience : current.cv.experience,
        languages: parsed.languages.length > 0 ? parsed.languages : current.cv.languages,
        skills: parsed.skills.length > 0 ? parsed.skills : current.cv.skills,
        drivingLicense: parsed.drivingLicense || current.cv.drivingLicense,
        otherSkills: parsed.otherSkills || current.cv.otherSkills,
        interests: parsed.interests || current.cv.interests,
      },
    }))
    setAiOutput('')
    setAiNote(
      t('cv.ai.imported', {
        education: parsed.education.length,
        experience: parsed.experience.length,
        languages: parsed.languages.length,
        skills: parsed.skills.length,
      }),
    )
  }

  const handleAiPolish = () => {
    setPolishError('')
    setPolishNote('')
    const result = parseCvImport(polishOutput)
    if (result.parsed.experience.length === 0) {
      setPolishError(t('cv.ai.polishNone'))
      return
    }
    setData((current) => ({
      ...current,
      cv: { ...current.cv, experience: result.parsed.experience },
    }))
    setPolishOutput('')
    setPolishNote(t('cv.ai.polishDone', { count: result.parsed.experience.length }))
  }

  const handleSignature = async (file: File | undefined) => {
    setSignatureError('')
    if (!file) return
    if (file.size > 1_000_000 || !/^image\/(png|jpe?g)$/i.test(file.type)) {
      setSignatureError(t('cv.closing.signatureTooLarge'))
      return
    }
    try {
      const dataUrl = await readFileAsDataUrl(file)
      updateCv({ signatureDataUrl: dataUrl })
    } catch {
      setSignatureError(t('common.unknownError'))
    }
  }

  const handleDownloadCv = async () => {
    setPreviewError('')
    try {
      const result = preview ?? (await generateCvPdf({ profile, cv }))
      const filename = `Lebenslauf_${sanitizeFilename(getLastName(profile.fullName), 'Nachname')}_${sanitizeFilename(
        getFirstName(profile.fullName),
        'Vorname',
      )}.pdf`
      downloadBytes(result.bytes, filename)
    } catch {
      setPreviewError(t('cv.preview.error'))
    }
  }

  const handleAttachmentFiles = async (files: FileList | File[]) => {
    setAttachmentError('')
    const next: PackageAttachment[] = []
    for (const file of Array.from(files)) {
      if (file.size > MAX_ATTACHMENT_SIZE) {
        setAttachmentError(t('common.fileTooLarge'))
        continue
      }
      if (isPdfFile(file)) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer())
          const info = await inspectPdf(bytes)
          next.push({
            id: newId(),
            file,
            kind: 'pdf',
            name: file.name,
            size: file.size,
            pageCount: info.pageCount,
            thumbnail: info.thumbnail,
          })
        } catch (error) {
          setAttachmentError(
            classifyPdfError(error) === 'password'
              ? t('combiner.passwordError')
              : t('combiner.corruptError'),
          )
        }
      } else if (isImageFile(file)) {
        try {
          const prepared = await prepareImageFile(file)
          next.push({
            id: newId(),
            file,
            kind: 'image',
            name: file.name,
            size: file.size,
            pageCount: 1,
            thumbnail: prepared.previewDataUrl,
            imageBytes: prepared.bytes,
          })
        } catch (error) {
          setAttachmentError(
            error instanceof ImageError && error.code === 'heic'
              ? t('combiner.heicError')
              : t('combiner.corruptError'),
          )
        }
      } else {
        setAttachmentError(t('combiner.corruptError'))
      }
    }
    if (next.length > 0) setAttachments((current) => [...current, ...next])
  }

  const addTrackerEntries = (companies: CompanyData[]) => {
    setData((current) => {
      const seen = new Set(
        current.tracker.map(
          (entry) =>
            `${entry.firma.trim().toLowerCase()}|${entry.beruf.trim().toLowerCase()}`,
        ),
      )
      const entries: TrackerEntry[] = []
      for (const company of companies) {
        const key = `${company.firma.trim().toLowerCase()}|${company.ausbildungsberuf.trim().toLowerCase()}`
        if (seen.has(key)) continue
        seen.add(key)
        entries.push({
          id: newId(),
          firma: company.firma,
          beruf: company.ausbildungsberuf,
          datum: toLocalIsoDate(),
          status: 'Geplant',
          link: company.quelle,
          notes: '',
          createdAt: new Date().toISOString(),
        })
      }
      return entries.length > 0
        ? { ...current, tracker: [...entries, ...current.tracker] }
        : current
    })
  }

  const handlePackage = async () => {
    setPackageError('')
    setPackageStatus('')
    if (data.companies.length === 0) {
      setPackageError(t('cv.package.needCompanies'))
      return
    }
    if (!data.masterLetter.trim()) {
      setPackageError(t('cv.package.needLetter'))
      return
    }
    setPackageBusy(true)
    setPackageProgress(0)
    const generated: CompanyData[] = []
    let compressionFailed = false
    try {
      const cvBytes = (await generateCvPdf({ profile, cv })).bytes
      const attachmentSources: MergeSource[] = []
      for (const item of attachments) {
        if (item.kind === 'pdf') {
          attachmentSources.push({
            kind: 'pdf',
            name: item.name,
            data: new Uint8Array(await item.file.arrayBuffer()),
          })
        } else if (item.imageBytes) {
          attachmentSources.push({ kind: 'image', name: item.name, data: item.imageBytes })
        }
      }

      const lastName = sanitizeFilename(getLastName(profile.fullName), 'Nachname')
      const firstName = sanitizeFilename(getFirstName(profile.fullName), 'Vorname')
      const base = buildApplicationFilename(lastName, firstName).replace(/\.pdf$/i, '')
      const zip = new JSZip()

      for (let index = 0; index < data.companies.length; index += 1) {
        const company = data.companies[index]
        const effectiveCompany = {
          ...company,
          ausbildungsberuf: company.ausbildungsberuf.trim() || profile.targetJob,
        }
        const letter = await generateLetterPdf({
          profile,
          company: effectiveCompany,
          masterLetter: data.masterLetter,
          anlagen: data.letter.anlagen,
          signatureDataUrl: data.letter.signatureDataUrl,
          senderAlign: data.letter.senderAlign,
        })
        const sources: MergeSource[] = [
          { kind: 'pdf', name: 'Anschreiben.pdf', data: letter.bytes },
          { kind: 'pdf', name: 'Lebenslauf.pdf', data: cvBytes },
          ...attachmentSources,
        ]
        let bytes = await mergeSources(sources, (fraction) =>
          setPackageProgress((index + fraction * 0.7) / data.companies.length),
        )
        if (target !== 'original') {
          try {
            const compressed = await compressPdfSmart(bytes, Number(target) * 1024 * 1024)
            bytes = compressed.bytes
          } catch {
            compressionFailed = true
          }
        }
        const filename = `${base}_${sanitizeFilename(company.firma, 'Firma')}.pdf`
        if (data.companies.length === 1) {
          downloadBytes(bytes, `${base}.pdf`)
        } else {
          zip.file(filename, bytes)
        }
        generated.push(effectiveCompany)
        setPackageProgress((index + 1) / data.companies.length)
      }

      if (data.companies.length > 1) {
        const blob = await zip.generateAsync({ type: 'blob' })
        downloadBlob(blob, `${base}.zip`)
        setPackageStatus(t('cv.package.doneBatch', { count: data.companies.length }))
      } else {
        setPackageStatus(t('cv.package.doneOne'))
      }
      if (compressionFailed) setPackageError(t('cv.package.compressionFailed'))
      addTrackerEntries(generated)
    } catch (error) {
      setPackageError(
        error instanceof MergeError
          ? error.code === 'password'
            ? t('combiner.passwordError')
            : t('combiner.corruptError')
          : t('cv.package.error'),
      )
    } finally {
      setPackageBusy(false)
    }
  }

  const attachmentsTotalPages = attachments.reduce((sum, item) => sum + item.pageCount, 0)
  const hasDateError =
    cv.education.some((entry) => rangeInvalid(entry.startDate, entry.endDate)) ||
    cv.experience.some((entry) => rangeInvalid(entry.startDate, entry.endDate))

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('cv.title')}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('cv.intro')}</p>
      </div>

      <HowItWorks />
      <StepIndicator steps={steps} current={step} onSelect={setStep} />

      {step === 0 && (
        <section className="space-y-4">
          <div className="card space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {t('cv.personal.title')}
              </h2>
              <p className="hint mt-1">{t('cv.personal.intro')}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="cv-name">{t('profile.fullName')}</label>
                <input
                  id="cv-name"
                  className="input"
                  value={profile.fullName}
                  onChange={(event) => updateProfile({ fullName: event.target.value })}
                  placeholder={t('profile.fullNamePlaceholder')}
                  autoComplete="name"
                />
              </div>
              <div>
                <label className="label" htmlFor="cv-street">{t('profile.street')}</label>
                <input
                  id="cv-street"
                  className="input"
                  value={profile.street}
                  onChange={(event) => updateProfile({ street: event.target.value })}
                  placeholder={t('profile.streetPlaceholder')}
                  autoComplete="street-address"
                />
              </div>
              <div>
                <label className="label" htmlFor="cv-plz">{t('profile.plzCity')}</label>
                <input
                  id="cv-plz"
                  className="input"
                  value={profile.plzCity}
                  onChange={(event) => updateProfile({ plzCity: event.target.value })}
                  placeholder={t('profile.plzCityPlaceholder')}
                  autoComplete="postal-code"
                />
              </div>
              <div>
                <label className="label" htmlFor="cv-phone">{t('profile.phone')}</label>
                <input
                  id="cv-phone"
                  className="input"
                  value={profile.phone}
                  onChange={(event) => updateProfile({ phone: event.target.value })}
                  placeholder={t('profile.phonePlaceholder')}
                  autoComplete="tel"
                />
              </div>
              <div>
                <label className="label" htmlFor="cv-email">{t('profile.email')}</label>
                <input
                  id="cv-email"
                  type="email"
                  className="input"
                  value={profile.email}
                  onChange={(event) => updateProfile({ email: event.target.value })}
                  placeholder={t('profile.emailPlaceholder')}
                  autoComplete="email"
                />
              </div>
              <div>
                <label className="label" htmlFor="cv-birth-date">
                  {t('cv.personal.birthDate')} <span className="font-normal">({t('common.optional')})</span>
                </label>
                <input
                  id="cv-birth-date"
                  className="input"
                  value={cv.personal.birthDate}
                  onChange={(event) => updatePersonal({ birthDate: event.target.value })}
                  placeholder={t('cv.personal.birthDatePlaceholder')}
                />
              </div>
              <div>
                <label className="label" htmlFor="cv-birth-place">
                  {t('cv.personal.birthPlace')} <span className="font-normal">({t('common.optional')})</span>
                </label>
                <input
                  id="cv-birth-place"
                  className="input"
                  value={cv.personal.birthPlace}
                  onChange={(event) => updatePersonal({ birthPlace: event.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="cv-nationality">
                  {t('cv.personal.nationality')} <span className="font-normal">({t('common.optional')})</span>
                </label>
                <input
                  id="cv-nationality"
                  className="input"
                  value={cv.personal.nationality}
                  onChange={(event) => updatePersonal({ nationality: event.target.value })}
                />
                <p className="hint mt-1">{t('cv.personal.nationalityHint')}</p>
              </div>
              <div>
                <label className="label" htmlFor="cv-country">
                  {t('cv.personal.country')} <span className="font-normal">({t('common.optional')})</span>
                </label>
                <input
                  id="cv-country"
                  className="input"
                  value={cv.personal.country}
                  onChange={(event) => updatePersonal({ country: event.target.value })}
                  placeholder={t('cv.personal.countryPlaceholder')}
                />
              </div>
            </div>
            <p className="hint">{t('cv.personal.shared')}</p>
          </div>

          <div className="card space-y-3">
            <PhotoCropper
              value={cv.personal.photoDataUrl}
              onChange={(photoDataUrl) => updatePersonal({ photoDataUrl })}
              title={t('cv.photo.title')}
              hint={t('cv.photo.hint')}
              uploadLabel={t('cv.photo.upload')}
              changeLabel={t('cv.photo.change')}
              removeLabel={t('cv.photo.remove')}
              zoomLabel={t('cv.photo.zoom')}
              horizontalLabel={t('cv.photo.horizontal')}
              verticalLabel={t('cv.photo.vertical')}
              applyLabel={t('cv.photo.apply')}
              cancelLabel={t('common.cancel')}
            />
            <p className="hint">{t('cv.photo.note')}</p>
          </div>

          <div className="card space-y-4">
            <details className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <summary className="cursor-pointer text-sm font-semibold text-slate-900 dark:text-white">
                {t('cv.ai.extractTitle')}
              </summary>
              <div className="mt-3 space-y-3">
                <p className="hint">{t('cv.ai.extractIntro')}</p>
                <CopyButton text={buildCvExtractPrompt()} label={t('cv.ai.copyExtract')} />
                <div>
                  <label className="label" htmlFor="cv-ai-output">{t('cv.ai.pasteLabel')}</label>
                  <textarea
                    id="cv-ai-output"
                    className="input min-h-[160px] resize-y font-mono text-sm"
                    value={aiOutput}
                    onChange={(event) => setAiOutput(event.target.value)}
                    placeholder="===LEBENSLAUF=== … ===ENDE==="
                  />
                </div>
                <button type="button" className="btn-secondary" onClick={handleAiImport} disabled={!aiOutput.trim()}>
                  {t('cv.ai.apply')}
                </button>
                {aiError && <Notice tone="danger">{aiError}</Notice>}
                {aiNote && <Notice tone="success">{aiNote}</Notice>}
                <Notice tone="warn">{t('cv.ai.warning')}</Notice>
              </div>
            </details>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="space-y-4">
          <div className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('cv.education.title')}</h2>
                <p className="hint mt-1">{t('cv.education.intro')}</p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  updateCv({ education: [...cv.education, emptyCvEducation()] })
                }
              >
                {t('cv.education.add')}
              </button>
            </div>

            {cv.education.length === 0 ? (
              <p className="hint">{t('cv.education.empty')}</p>
            ) : (
              <div className="space-y-3">
                {cv.education.map((entry, index) => (
                  <div key={entry.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="badge badge-ok">{t('cv.education.entry', { number: index + 1 })}</span>
                      <div className="flex gap-1">
                        <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ education: moveItem(cv.education, index, -1) })} disabled={index === 0} aria-label={t('combiner.moveUp')}>↑</button>
                        <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ education: moveItem(cv.education, index, 1) })} disabled={index === cv.education.length - 1} aria-label={t('combiner.moveDown')}>↓</button>
                        <button type="button" className="btn-danger h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ education: cv.education.filter((item) => item.id !== entry.id) })} aria-label={t('combiner.remove')}>×</button>
                      </div>
                    </div>
                    {emptyEducation(entry) && <Notice tone="warn">{t('cv.validation.emptyEntry')}</Notice>}
                    {rangeInvalid(entry.startDate, entry.endDate) && <Notice tone="danger">{t('cv.validation.dateRange')}</Notice>}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label">{t('cv.education.institution')}</label>
                        <input className="input" value={entry.institution} onChange={(event) => updateEducation(entry.id, { institution: event.target.value })} />
                      </div>
                      <div>
                        <label className="label">{t('cv.education.degree')}</label>
                        <input className="input" value={entry.degree} onChange={(event) => updateEducation(entry.id, { degree: event.target.value })} />
                      </div>
                      <div>
                        <label className="label">{t('cv.education.start')}</label>
                        <input className="input" value={entry.startDate} onChange={(event) => updateEducation(entry.id, { startDate: event.target.value })} placeholder="09/2018" />
                      </div>
                      <div>
                        <label className="label">{t('cv.education.end')}</label>
                        <input className="input" value={entry.endDate} onChange={(event) => updateEducation(entry.id, { endDate: event.target.value })} placeholder="06/2022" />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="label">{t('cv.education.note')}</label>
                        <input className="input" value={entry.note} onChange={(event) => updateEducation(entry.id, { note: event.target.value })} placeholder={t('cv.education.notePlaceholder')} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {hasDateError && <Notice tone="warn">{t('cv.validation.dateRangeHint')}</Notice>}
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4">
          <div className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('cv.experience.title')}</h2>
                <p className="hint mt-1">{t('cv.experience.intro')}</p>
              </div>
              <button type="button" className="btn-secondary" onClick={() => updateCv({ experience: [...cv.experience, emptyCvExperience()] })}>
                {t('cv.experience.add')}
              </button>
            </div>

            {cv.experience.length === 0 ? (
              <p className="hint">{t('cv.experience.empty')}</p>
            ) : (
              <div className="space-y-3">
                {cv.experience.map((entry, index) => (
                  <div key={entry.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="badge badge-ok">{t('cv.experience.entry', { number: index + 1 })}</span>
                      <div className="flex gap-1">
                        <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ experience: moveItem(cv.experience, index, -1) })} disabled={index === 0} aria-label={t('combiner.moveUp')}>↑</button>
                        <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ experience: moveItem(cv.experience, index, 1) })} disabled={index === cv.experience.length - 1} aria-label={t('combiner.moveDown')}>↓</button>
                        <button type="button" className="btn-danger h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ experience: cv.experience.filter((item) => item.id !== entry.id) })} aria-label={t('combiner.remove')}>×</button>
                      </div>
                    </div>
                    {emptyExperience(entry) && <Notice tone="warn">{t('cv.validation.emptyEntry')}</Notice>}
                    {rangeInvalid(entry.startDate, entry.endDate) && <Notice tone="danger">{t('cv.validation.dateRange')}</Notice>}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label">{t('cv.experience.employer')}</label>
                        <input className="input" value={entry.employer} onChange={(event) => updateExperience(entry.id, { employer: event.target.value })} />
                      </div>
                      <div>
                        <label className="label">{t('cv.experience.role')}</label>
                        <input className="input" value={entry.role} onChange={(event) => updateExperience(entry.id, { role: event.target.value })} />
                      </div>
                      <div>
                        <label className="label">{t('cv.experience.start')}</label>
                        <input className="input" value={entry.startDate} onChange={(event) => updateExperience(entry.id, { startDate: event.target.value })} placeholder="07/2023" />
                      </div>
                      <div>
                        <label className="label">{t('cv.experience.end')}</label>
                        <input className="input" value={entry.endDate} onChange={(event) => updateExperience(entry.id, { endDate: event.target.value })} placeholder="heute" />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="label">{t('cv.experience.bullets')}</label>
                        <textarea
                          className="input min-h-[110px] resize-y"
                          value={entry.bullets.join('\n')}
                          onChange={(event) =>
                            updateExperience(entry.id, {
                              bullets: event.target.value.split(/\r?\n/),
                            })
                          }
                          placeholder={t('cv.experience.bulletsPlaceholder')}
                        />
                        <p className="hint mt-1">{t('cv.experience.bulletsHint')}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {hasDateError && <Notice tone="warn">{t('cv.validation.dateRangeHint')}</Notice>}
          </div>

          <div className="card space-y-4">
            <details className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <summary className="cursor-pointer text-sm font-semibold text-slate-900 dark:text-white">
                {t('cv.ai.polishTitle')}
              </summary>
              <div className="mt-3 space-y-3">
                <p className="hint">{t('cv.ai.polishIntro')}</p>
                <CopyButton text={buildCvPolishPrompt(cv, profile)} label={t('cv.ai.copyPolish')} />
                <div>
                  <label className="label" htmlFor="cv-polish-output">{t('cv.ai.pasteLabel')}</label>
                  <textarea
                    id="cv-polish-output"
                    className="input min-h-[160px] resize-y font-mono text-sm"
                    value={polishOutput}
                    onChange={(event) => setPolishOutput(event.target.value)}
                    placeholder="===BERUF=== … ===ENDE==="
                  />
                </div>
                <button type="button" className="btn-secondary" onClick={handleAiPolish} disabled={!polishOutput.trim()}>
                  {t('cv.ai.polishApply')}
                </button>
                {polishError && <Notice tone="danger">{polishError}</Notice>}
                {polishNote && <Notice tone="success">{polishNote}</Notice>}
                <Notice tone="warn">{t('cv.ai.warning')}</Notice>
              </div>
            </details>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="space-y-4">
          <div className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('cv.skills.languagesTitle')}</h2>
                <p className="hint mt-1">{t('cv.skills.languagesIntro')}</p>
              </div>
              <button type="button" className="btn-secondary" onClick={() => updateCv({ languages: [...cv.languages, emptyCvLanguage()] })}>
                {t('cv.skills.addLanguage')}
              </button>
            </div>
            {cv.languages.length === 0 ? (
              <p className="hint">{t('cv.skills.noLanguages')}</p>
            ) : (
              <div className="space-y-3">
                {cv.languages.map((entry, index) => (
                  <div key={entry.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="badge badge-ok">{t('cv.skills.languageEntry', { number: index + 1 })}</span>
                      <div className="flex gap-1">
                        <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ languages: moveItem(cv.languages, index, -1) })} disabled={index === 0} aria-label={t('combiner.moveUp')}>↑</button>
                        <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ languages: moveItem(cv.languages, index, 1) })} disabled={index === cv.languages.length - 1} aria-label={t('combiner.moveDown')}>↓</button>
                        <button type="button" className="btn-danger h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ languages: cv.languages.filter((item) => item.id !== entry.id) })} aria-label={t('combiner.remove')}>×</button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="label">{t('cv.skills.language')}</label>
                        <input className="input" value={entry.name} onChange={(event) => updateLanguage(entry.id, { name: event.target.value })} placeholder="Deutsch" />
                      </div>
                      <div>
                        <label className="label">{t('cv.skills.level')}</label>
                        <input className="input" value={entry.level} onChange={(event) => updateLanguage(entry.id, { level: event.target.value })} placeholder="B2" />
                      </div>
                      <div>
                        <label className="label">{t('cv.skills.certificate')}</label>
                        <input className="input" value={entry.certificate} onChange={(event) => updateLanguage(entry.id, { certificate: event.target.value })} placeholder="telc Deutsch B2" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('cv.skills.skillsTitle')}</h2>
                <p className="hint mt-1">{t('cv.skills.skillsIntro')}</p>
              </div>
              <button type="button" className="btn-secondary" onClick={() => updateCv({ skills: [...cv.skills, emptyCvSkill()] })}>
                {t('cv.skills.addSkill')}
              </button>
            </div>
            {cv.skills.length === 0 ? (
              <p className="hint">{t('cv.skills.noSkills')}</p>
            ) : (
              <div className="space-y-3">
                {cv.skills.map((entry, index) => (
                  <div key={entry.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="badge badge-ok">{t('cv.skills.skillEntry', { number: index + 1 })}</span>
                      <div className="flex gap-1">
                        <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ skills: moveItem(cv.skills, index, -1) })} disabled={index === 0} aria-label={t('combiner.moveUp')}>↑</button>
                        <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ skills: moveItem(cv.skills, index, 1) })} disabled={index === cv.skills.length - 1} aria-label={t('combiner.moveDown')}>↓</button>
                        <button type="button" className="btn-danger h-10 min-h-0 w-10 px-0 py-0" onClick={() => updateCv({ skills: cv.skills.filter((item) => item.id !== entry.id) })} aria-label={t('combiner.remove')}>×</button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label">{t('cv.skills.skill')}</label>
                        <input className="input" value={entry.name} onChange={(event) => updateSkill(entry.id, { name: event.target.value })} placeholder="Excel" />
                      </div>
                      <div>
                        <label className="label">{t('cv.skills.level')}</label>
                        <input className="input" value={entry.level} onChange={(event) => updateSkill(entry.id, { level: event.target.value })} placeholder={t('cv.skills.levelPlaceholder')} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('cv.skills.otherTitle')}</h2>
            <div>
              <label className="label" htmlFor="cv-driving">{t('cv.skills.driving')}</label>
              <input id="cv-driving" className="input" value={cv.drivingLicense} onChange={(event) => updateCv({ drivingLicense: event.target.value })} placeholder="B" />
            </div>
            <div>
              <label className="label" htmlFor="cv-other">{t('cv.skills.other')}</label>
              <textarea id="cv-other" className="input min-h-[90px] resize-y" value={cv.otherSkills} onChange={(event) => updateCv({ otherSkills: event.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="cv-interests">{t('cv.skills.interests')}</label>
              <textarea id="cv-interests" className="input min-h-[90px] resize-y" value={cv.interests} onChange={(event) => updateCv({ interests: event.target.value })} />
            </div>
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="space-y-4">
          <div className="card space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('cv.closing.title')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="cv-closing-place">{t('cv.closing.place')}</label>
                <input id="cv-closing-place" className="input" value={cv.closingPlace} onChange={(event) => updateCv({ closingPlace: event.target.value })} placeholder={t('profile.ortPlaceholder')} />
              </div>
              <div>
                <label className="label" htmlFor="cv-closing-date">{t('cv.closing.date')}</label>
                <input id="cv-closing-date" type="date" className="input" value={cv.closingDate} onChange={(event) => updateCv({ closingDate: event.target.value })} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="cv-signature">{t('cv.closing.signature')}</label>
              <input
                id="cv-signature"
                type="file"
                accept="image/png,image/jpeg"
                className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-700 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-brand-800 dark:text-slate-200 dark:file:bg-brand-600"
                onChange={(event) => void handleSignature(event.target.files?.[0])}
              />
              <p className="hint mt-1">{t('cv.closing.signatureHint')}</p>
              {cv.signatureDataUrl && (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <img src={cv.signatureDataUrl} alt={t('generate.signatureAlt')} className="max-h-20 rounded border border-slate-200 bg-white p-1 dark:border-slate-700" />
                  <button type="button" className="btn-danger" onClick={() => updateCv({ signatureDataUrl: '' })}>
                    {t('cv.closing.signatureRemove')}
                  </button>
                </div>
              )}
              {signatureError && <Notice tone="danger">{signatureError}</Notice>}
            </div>
          </div>

          <div className="card space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('cv.layout.title')}</h2>
            <p className="hint">{t('cv.layout.intro')}</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {(['classic', 'modern', 'executive'] as CvTemplate[]).map((template) => (
                <label
                  key={template}
                  className={`flex min-h-[72px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 ${
                    cv.template === template
                      ? 'border-brand-500 bg-brand-50 text-brand-900 dark:border-brand-500 dark:bg-brand-950/50 dark:text-brand-100'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <input type="radio" name="cv-template" value={template} checked={cv.template === template} onChange={() => updateCv({ template })} className="h-5 w-5 accent-brand-600" />
                  <span>
                    <span className="block text-sm font-semibold">{t(`cv.layout.${template}`)}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{t(`cv.layout.${template}Hint`)}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600">
                <input
                  type="checkbox"
                  checked={cv.compact}
                  onChange={(event) => updateCv({ compact: event.target.checked })}
                  className="h-5 w-5 accent-brand-600"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{t('cv.layout.compact')}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{t('cv.layout.compactHint')}</span>
                </span>
              </label>
              <label className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600">
                <input
                  type="checkbox"
                  checked={cv.showPersonalSection}
                  onChange={(event) => updateCv({ showPersonalSection: event.target.checked })}
                  className="h-5 w-5 accent-brand-600"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{t('cv.layout.personalSection')}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{t('cv.layout.personalSectionHint')}</span>
                </span>
              </label>
            </div>
          </div>

          <div className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('cv.preview.title')}</h2>
              <button type="button" className="btn-primary" onClick={() => void handleDownloadCv()} disabled={previewLoading}>
                {t('cv.preview.download')}
              </button>
            </div>
            <p className="hint">{t('cv.preview.intro')}</p>
            <PdfPreview bytes={preview?.bytes ?? null} loading={previewLoading} error={previewError} />
            {preview?.autoCompact && (
              <Notice tone="info">{t('cv.preview.compactApplied')}</Notice>
            )}
            {preview && preview.pageCount > 2 && (
              <Notice tone="warn">{t('cv.preview.tooLong')}</Notice>
            )}
            {preview && preview.pageCount > 1 && (
              <Notice tone="info">{t('cv.preview.pageBreak', { count: preview.pageCount })}</Notice>
            )}
          </div>

          <div className="card space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('cv.package.title')}</h2>
              <p className="hint mt-1">{t('cv.package.intro')}</p>
            </div>

            <div className="rounded-xl border-2 border-dashed border-slate-300 p-4 text-center dark:border-slate-600">
              <input
                ref={attachmentInputRef}
                type="file"
                multiple
                accept=".pdf,application/pdf,image/*,.heic,.heif"
                className="sr-only"
                onChange={(event) => {
                  if (event.target.files?.length) void handleAttachmentFiles(event.target.files)
                  event.target.value = ''
                }}
              />
              <button type="button" className="btn-secondary" onClick={() => attachmentInputRef.current?.click()}>
                {t('cv.package.addAttachments')}
              </button>
              <p className="hint mt-2">{t('combiner.dropHint')}</p>
            </div>
            {attachmentError && <Notice tone="warn">{attachmentError}</Notice>}

            {attachments.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="hint">{t('cv.package.attachmentCount', { count: attachments.length })}</span>
                  <span className="hint">{t('combiner.pageCount', { count: attachmentsTotalPages })}</span>
                </div>
                {attachments.map((item, index) => (
                  <div key={item.id} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                    <img src={item.thumbnail} alt="" className="h-14 w-11 shrink-0 rounded border border-slate-200 bg-white object-contain dark:border-slate-700" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.kind === 'pdf' ? t('combiner.pdf') : t('combiner.image')} · {t('combiner.pageCount', { count: item.pageCount })} · {formatBytes(item.size)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => setAttachments((current) => moveItem(current, index, -1))} disabled={index === 0} aria-label={t('combiner.moveUp')}>↑</button>
                      <button type="button" className="btn-secondary h-10 min-h-0 w-10 px-0 py-0" onClick={() => setAttachments((current) => moveItem(current, index, 1))} disabled={index === attachments.length - 1} aria-label={t('combiner.moveDown')}>↓</button>
                      <button type="button" className="btn-danger h-10 min-h-0 w-10 px-0 py-0" onClick={() => setAttachments((current) => current.filter((entry) => entry.id !== item.id))} aria-label={t('combiner.remove')}>×</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <fieldset>
              <legend className="label">{t('combiner.target')}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {([
                  ['original', t('combiner.targetOriginal')],
                  ['5', t('combiner.target5')],
                  ['2', t('combiner.target2')],
                  ['1', t('combiner.target1')],
                ] as Array<[Target, string]>).map(([value, label]) => (
                  <label key={value} className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 ${target === value ? 'border-brand-500 bg-brand-50 text-brand-900 dark:border-brand-500 dark:bg-brand-950/50 dark:text-brand-100' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}>
                    <input type="radio" name="cv-package-target" value={value} checked={target === value} onChange={() => setTarget(value)} className="h-5 w-5 accent-brand-600" />
                    <span className="text-sm font-semibold">{label}</span>
                  </label>
                ))}
              </div>
              <p className="hint mt-2">{t('combiner.compressionHint')}</p>
            </fieldset>

            <Notice tone="info">{t('combiner.suggestHint')}</Notice>

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-primary" onClick={() => void handlePackage()} disabled={packageBusy}>
                {packageBusy ? <Spinner /> : null}
                {t('cv.package.create', { count: data.companies.length })}
              </button>
            </div>

            {packageBusy && (
              <div className="space-y-1" aria-live="polite">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {t('cv.package.progress', { percent: Math.round(packageProgress * 100) })}
                </p>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${Math.max(2, Math.round(packageProgress * 100))}%` }} />
                </div>
              </div>
            )}
            {packageStatus && <Notice tone="success">{packageStatus}</Notice>}
            {packageError && <Notice tone="danger">{packageError}</Notice>}
            {data.companies.length === 0 && <Notice tone="warn">{t('cv.package.needCompanies')}</Notice>}
            {!data.masterLetter.trim() && <Notice tone="warn">{t('cv.package.needLetter')}</Notice>}
          </div>

          <div className="flex flex-wrap justify-between gap-3">
            <button type="button" className="btn-secondary" onClick={() => setStep(3)}>{t('common.back')}</button>
          </div>
        </section>
      )}

      {step < 4 && (
        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" className="btn-secondary" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
            {t('common.back')}
          </button>
          <button type="button" className="btn-primary" onClick={() => setStep(Math.min(4, step + 1))}>
            {t('common.next')}
          </button>
        </div>
      )}
    </div>
  )
}
