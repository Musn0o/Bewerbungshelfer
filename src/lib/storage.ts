import {
  APPLICATION_STATUSES,
  AppData,
  ApplicationStatus,
  CompanyData,
  EMPTY_PROFILE,
  Profile,
  TrackerEntry,
  emptyCompany,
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
    profile: sanitizeProfile(raw.profile),
    masterLetter: asString(raw.masterLetter),
    companies,
    tracker,
    letter,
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
  version: 1
  exportedAt: string
  data: AppData
}

export function buildBackup(data: AppData): BackupFile {
  return {
    app: 'Bewerbungshelfer',
    version: 1,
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
