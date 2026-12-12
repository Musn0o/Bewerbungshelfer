import {
  APPLICATION_STATUSES,
  AppData,
  ApplicationStatus,
  CompanyData,
  CvData,
  CvEducationEntry,
  CvExperienceEntry,
  CvLanguageEntry,
  CvSkillEntry,
  EMPTY_PROFILE,
  Profile,
  STORAGE_SCHEMA_VERSION,
  TrackerEntry,
  emptyCompany,
  emptyCv,
  emptyCvEducation,
  emptyCvExperience,
  emptyCvLanguage,
  emptyCvSkill,
  emptyData,
  newId,
} from './types'

const DATA_KEY = 'bh.data.v1'

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sanitizeProfile(raw: unknown): Profile {
  if (!isObject(raw)) return { ...EMPTY_PROFILE }
  return {
    fullName: asString(raw.fullName),
    street: asString(raw.street),
    plzCity: asString(raw.plzCity),
    phone: asString(raw.phone),
    email: asString(raw.email),
    ort: asString(raw.ort),
    targetJob: asString(raw.targetJob),
  }
}

function sanitizeCompany(raw: unknown): CompanyData {
  const base = emptyCompany()
  if (!isObject(raw)) return base
  const availability = asString(raw.ausbildungVerfuegbar)
  return {
    ...base,
    id: asString(raw.id) || newId(),
    firma: asString(raw.firma),
    strasse: asString(raw.strasse),
    plzOrt: asString(raw.plzOrt),
    ansprechpartner: asString(raw.ansprechpartner),
    anrede: asString(raw.anrede),
    ausbildungsberuf: asString(raw.ausbildungsberuf),
    beginn: asString(raw.beginn),
    bewerbungsfrist: asString(raw.bewerbungsfrist),
    ausbildungVerfuegbar:
      availability === 'JA' || availability === 'NEIN' || availability === 'UNKLAR'
        ? availability
        : '',
    persoenlicherSatz: asString(raw.persoenlicherSatz),
    quelle: asString(raw.quelle),
  }
}

function sanitizeTrackerEntry(raw: unknown): TrackerEntry | null {
  if (!isObject(raw)) return null
  const status = asString(raw.status) as ApplicationStatus
  const safeStatus: ApplicationStatus = APPLICATION_STATUSES.includes(status) ? status : 'Geplant'
  return {
    id: asString(raw.id) || newId(),
    firma: asString(raw.firma),
    beruf: asString(raw.beruf),
    datum: asString(raw.datum),
    status: safeStatus,
    link: asString(raw.link),
    notes: asString(raw.notes),
    createdAt: asString(raw.createdAt) || new Date().toISOString(),
  }
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => asString(item).trim()).filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*[-*•]\s*/, '').trim())
      .filter(Boolean)
  }
  return []
}

function sanitizeCvEducation(raw: unknown): CvEducationEntry | null {
  if (!isObject(raw)) return null
  const entry = emptyCvEducation(asString(raw.id) || newId())
  entry.institution = asString(raw.institution)
  entry.degree = asString(raw.degree)
  entry.startDate = asString(raw.startDate)
  entry.endDate = asString(raw.endDate)
  entry.note = asString(raw.note)
  return entry.institution || entry.degree || entry.startDate || entry.endDate || entry.note
    ? entry
    : null
}

function sanitizeCvExperience(raw: unknown): CvExperienceEntry | null {
  if (!isObject(raw)) return null
  const entry = emptyCvExperience(asString(raw.id) || newId())
  entry.employer = asString(raw.employer)
  entry.role = asString(raw.role)
  entry.startDate = asString(raw.startDate)
  entry.endDate = asString(raw.endDate)
  const bullets = asStringArray(raw.bullets)
  entry.bullets = bullets.length > 0 ? bullets : ['']
  return entry.employer || entry.role || entry.startDate || entry.endDate || bullets.length > 0
    ? entry
    : null
}

function sanitizeCvLanguage(raw: unknown): CvLanguageEntry | null {
  if (!isObject(raw)) return null
  const entry = emptyCvLanguage(asString(raw.id) || newId())
  entry.name = asString(raw.name)
  entry.level = asString(raw.level)
  entry.certificate = asString(raw.certificate)
  return entry.name || entry.level || entry.certificate ? entry : null
}

function sanitizeCvSkill(raw: unknown): CvSkillEntry | null {
  if (!isObject(raw)) return null
  const entry = emptyCvSkill(asString(raw.id) || newId())
  entry.name = asString(raw.name)
  entry.level = asString(raw.level)
  return entry.name || entry.level ? entry : null
}

function sanitizeCv(raw: unknown): CvData {
  const base = emptyCv()
  if (!isObject(raw)) return base
  const personal = isObject(raw.personal) ? raw.personal : {}
  const template = asString(raw.template)
  return {
    template:
      template === 'modern' || template === 'executive' || template === 'classic'
        ? template
        : base.template,
    compact: typeof raw.compact === 'boolean' ? raw.compact : base.compact,
    showPersonalSection:
      typeof raw.showPersonalSection === 'boolean'
        ? raw.showPersonalSection
        : base.showPersonalSection,
    personal: {
      birthDate: asString(personal.birthDate),
      birthPlace: asString(personal.birthPlace),
      nationality: asString(personal.nationality),
      country: asString(personal.country),
      photoDataUrl: asString(personal.photoDataUrl),
    },
    education: Array.isArray(raw.education)
      ? raw.education
          .map(sanitizeCvEducation)
          .filter((entry): entry is CvEducationEntry => entry !== null)
      : [],
    experience: Array.isArray(raw.experience)
      ? raw.experience
          .map(sanitizeCvExperience)
          .filter((entry): entry is CvExperienceEntry => entry !== null)
      : [],
    languages: Array.isArray(raw.languages)
      ? raw.languages
          .map(sanitizeCvLanguage)
          .filter((entry): entry is CvLanguageEntry => entry !== null)
      : [],
    skills: Array.isArray(raw.skills)
      ? raw.skills
          .map(sanitizeCvSkill)
          .filter((entry): entry is CvSkillEntry => entry !== null)
      : [],
    drivingLicense: asString(raw.drivingLicense),
    otherSkills: asString(raw.otherSkills),
    interests: asString(raw.interests),
    closingPlace: asString(raw.closingPlace),
    closingDate: asString(raw.closingDate, base.closingDate),
    signatureDataUrl: asString(raw.signatureDataUrl),
  }
}

export function sanitizeLoadedData(raw: unknown): AppData {
  const base = emptyData()
  if (!isObject(raw)) return base
  const companies = Array.isArray(raw.companies)
    ? raw.companies
        .map(sanitizeCompany)
        .filter(
          (company) =>
            company.firma ||
            company.strasse ||
            company.plzOrt ||
            company.ausbildungsberuf ||
            company.quelle,
        )
    : []
  const tracker = Array.isArray(raw.tracker)
    ? raw.tracker.map(sanitizeTrackerEntry).filter((entry): entry is TrackerEntry => entry !== null)
    : []
  const letter = isObject(raw.letter)
    ? {
        anlagen: asString(raw.letter.anlagen, base.letter.anlagen),
        signatureDataUrl: asString(raw.letter.signatureDataUrl),
        senderAlign: raw.letter.senderAlign === 'right' ? ('right' as const) : ('left' as const),
      }
    : base.letter

  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    profile: sanitizeProfile(raw.profile),
    masterLetter: asString(raw.masterLetter),
    companies,
    tracker,
    letter,
    cv: sanitizeCv(raw.cv),
  }
}

export function isStorageAvailable(): boolean {
  try {
    const testKey = `${DATA_KEY}.test`
    localStorage.setItem(testKey, '1')
    localStorage.removeItem(testKey)
    return true
  } catch {
    return false
  }
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(DATA_KEY)
    if (!raw) return emptyData()
    return sanitizeLoadedData(JSON.parse(raw))
  } catch {
    return emptyData()
  }
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function clearData(): void {
  try {
    localStorage.removeItem(DATA_KEY)
  } catch {
    /* ignore */
  }
}

export interface BackupFile {
  app: 'Bewerbungshelfer'
  version: number
  exportedAt: string
  data: AppData
}

export function buildBackup(data: AppData): BackupFile {
  return {
    app: 'Bewerbungshelfer',
    version: STORAGE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  }
}

export function parseBackup(raw: string): AppData {
  const parsed: unknown = JSON.parse(raw)
  if (!isObject(parsed)) throw new Error('Invalid backup')
  const payload = 'data' in parsed ? parsed.data : parsed
  const data = sanitizeLoadedData(payload)
  if (!isObject(payload)) throw new Error('Invalid backup')
  return data
}
