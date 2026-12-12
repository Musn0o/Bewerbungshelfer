export type Availability = '' | 'JA' | 'NEIN' | 'UNKLAR'

export interface Profile {
  fullName: string
  street: string
  plzCity: string
  phone: string
  email: string
  ort: string
  targetJob: string
}

export interface CompanyData {
  id: string
  firma: string
  strasse: string
  plzOrt: string
  ansprechpartner: string
  anrede: string
  ausbildungsberuf: string
  beginn: string
  bewerbungsfrist: string
  ausbildungVerfuegbar: Availability
  persoenlicherSatz: string
  quelle: string
}

export type ApplicationStatus =
  | 'Geplant'
  | 'Gesendet'
  | 'Antwort'
  | 'Einladung'
  | 'Absage'
  | 'Zusage'

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'Geplant',
  'Gesendet',
  'Antwort',
  'Einladung',
  'Absage',
  'Zusage',
]

export interface TrackerEntry {
  id: string
  firma: string
  beruf: string
  datum: string
  status: ApplicationStatus
  link: string
  notes: string
  createdAt: string
}

export type SenderAlign = 'left' | 'right'

export interface LetterSettings {
  anlagen: string
  signatureDataUrl: string
  senderAlign: SenderAlign
}

export type CvTemplate = 'classic' | 'modern' | 'executive'

export interface CvPersonal {
  birthDate: string
  birthPlace: string
  nationality: string
  country: string
  photoDataUrl: string
}

export interface CvEducationEntry {
  id: string
  institution: string
  degree: string
  startDate: string
  endDate: string
  note: string
}

export interface CvExperienceEntry {
  id: string
  employer: string
  role: string
  startDate: string
  endDate: string
  bullets: string[]
}

export interface CvLanguageEntry {
  id: string
  name: string
  level: string
  certificate: string
}

export interface CvSkillEntry {
  id: string
  name: string
  level: string
}

export interface CvData {
  template: CvTemplate
  compact: boolean
  showPersonalSection: boolean
  personal: CvPersonal
  education: CvEducationEntry[]
  experience: CvExperienceEntry[]
  languages: CvLanguageEntry[]
  skills: CvSkillEntry[]
  drivingLicense: string
  otherSkills: string
  interests: string
  closingPlace: string
  closingDate: string
  signatureDataUrl: string
}

export const STORAGE_SCHEMA_VERSION = 2

export interface AppData {
  schemaVersion: number
  profile: Profile
  masterLetter: string
  companies: CompanyData[]
  tracker: TrackerEntry[]
  letter: LetterSettings
  cv: CvData
}

export const EMPTY_PROFILE: Profile = {
  fullName: '',
  street: '',
  plzCity: '',
  phone: '',
  email: '',
  ort: '',
  targetJob: '',
}

export function emptyCompany(id: string = newId()): CompanyData {
  return {
    id,
    firma: '',
    strasse: '',
    plzOrt: '',
    ansprechpartner: '',
    anrede: '',
    ausbildungsberuf: '',
    beginn: '',
    bewerbungsfrist: '',
    ausbildungVerfuegbar: '',
    persoenlicherSatz: '',
    quelle: '',
  }
}

function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function emptyCvEducation(id: string = newId()): CvEducationEntry {
  return { id, institution: '', degree: '', startDate: '', endDate: '', note: '' }
}

export function emptyCvExperience(id: string = newId()): CvExperienceEntry {
  return { id, employer: '', role: '', startDate: '', endDate: '', bullets: [''] }
}

export function emptyCvLanguage(id: string = newId()): CvLanguageEntry {
  return { id, name: '', level: '', certificate: '' }
}

export function emptyCvSkill(id: string = newId()): CvSkillEntry {
  return { id, name: '', level: '' }
}

export function emptyCv(): CvData {
  return {
    template: 'classic',
    compact: false,
    showPersonalSection: false,
    personal: {
      birthDate: '',
      birthPlace: '',
      nationality: '',
      country: '',
      photoDataUrl: '',
    },
    education: [],
    experience: [],
    languages: [],
    skills: [],
    drivingLicense: '',
    otherSkills: '',
    interests: '',
    closingPlace: '',
    closingDate: todayIso(),
    signatureDataUrl: '',
  }
}

export function emptyData(): AppData {
  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    profile: { ...EMPTY_PROFILE },
    masterLetter: '',
    companies: [],
    tracker: [],
    letter: {
      anlagen: 'Lebenslauf, Zeugnisse',
      signatureDataUrl: '',
      senderAlign: 'left',
    },
    cv: emptyCv(),
  }
}

export function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID()
    }
  } catch {
    /* ignore */
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function getLastName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : ''
}

export function getFirstName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  return parts.length > 1 ? parts[0] : ''
}

/**
 * Accepts both "10115 Berlin" and "Berlin 10115" and returns
 * postcode/city in the German convention (postcode first).
 */
export function splitPostcodeCity(value: string): { postcode: string; city: string } {
  const clean = (value ?? '').trim()
  const postcodeFirst = clean.match(/^(\d{4,5})\s+(.+)$/)
  if (postcodeFirst) {
    return { postcode: postcodeFirst[1], city: postcodeFirst[2].trim() }
  }
  const cityFirst = clean.match(/^(.+?)\s+(\d{4,5})$/)
  if (cityFirst) {
    return { postcode: cityFirst[2], city: cityFirst[1].trim() }
  }
  return { postcode: '', city: clean }
}

export function formatPostcodeCity(value: string): string {
  const { postcode, city } = splitPostcodeCity(value)
  if (postcode && city) return `${postcode} ${city}`
  return (value ?? '').trim()
}

export function cityFromPlzCity(plzCity: string): string {
  return splitPostcodeCity(plzCity).city
}
